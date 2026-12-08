import { FlightScheduleService } from './flight-schedule.service';

describe('FlightScheduleService', () => {
  const airlinesList = [
    {
      _id: 'a1',
      name: 'SkyHorizon Airways',
      code: 'SH',
      active: true,
      baggagePolicy: { freeBags: 1, bagWeightKg: 23, extraBagPrice: 35, maxExtraBags: 3 },
      cancellationPolicy: [{ daysBefore: 7, refundPercent: 100 }],
    },
    {
      _id: 'a2',
      name: 'Nile Meridian',
      code: 'NM',
      active: true,
      baggagePolicy: { freeBags: 1, bagWeightKg: 23, extraBagPrice: 30, maxExtraBags: 3 },
      cancellationPolicy: [{ daysBefore: 7, refundPercent: 100 }],
    },
  ];

  const makeReferenceData = () =>
    ({
      findAirport: jest.fn((code: string) => {
        const upper = code.trim().toUpperCase();
        if (upper === 'CAI') return { code: 'CAI', timeZone: 'Africa/Cairo' };
        if (upper === 'DXB') return { code: 'DXB', timeZone: 'Asia/Dubai' };
        return null;
      }),
    }) as never;

  const makeAirlinesModel = () => ({
    updateOne: jest.fn().mockResolvedValue({ upsertedCount: 1 }),
    find: jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(airlinesList),
    }),
  });

  it('seeds default airlines idempotently', async () => {
    const airlines = makeAirlinesModel();
    const service = new FlightScheduleService({} as never, airlines as never, makeReferenceData());
    await service.ensureSeedAirlines();
    expect(airlines.updateOne).toHaveBeenCalledTimes(5);
  });

  it('generates varied-timing flights with all 4 cabins for any future date between two airports', async () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const flights = {
      countDocuments: jest.fn().mockResolvedValue(0),
      insertMany: jest.fn().mockResolvedValue([]),
    };
    const airlines = makeAirlinesModel();
    const service = new FlightScheduleService(flights as never, airlines as never, makeReferenceData());

    await service.ensureRouteDateFlights('CAI', 'DXB', futureDate, 'Africa/Cairo');

    expect(flights.insertMany).toHaveBeenCalledTimes(1);
    const createdDocs = flights.insertMany.mock.calls[0][0] as Array<{
      departureAirport: string;
      arrivalAirport: string;
      departureAt: Date;
      cabins: Array<{ category: string; seats: number }>;
    }>;
    expect(createdDocs).toHaveLength(5);
    expect(createdDocs.every((d) => d.departureAirport === 'CAI' && d.arrivalAirport === 'DXB')).toBe(true);

    // Timings vary across the day
    const hours = createdDocs.map((d) => d.departureAt.getTime());
    expect(new Set(hours).size).toBe(5);

    // Every generated flight offers First, Business, Premium Economy, Economy
    expect(createdDocs[0].cabins.map((c) => c.category)).toEqual([
      'First',
      'Business',
      'Premium Economy',
      'Economy',
    ]);
  });

  it('skips generation when 4 or more scheduled flights already exist', async () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const flights = {
      countDocuments: jest.fn().mockResolvedValue(4),
      insertMany: jest.fn(),
    };
    const service = new FlightScheduleService(flights as never, makeAirlinesModel() as never, makeReferenceData());

    await service.ensureRouteDateFlights('CAI', 'DXB', futureDate, 'Africa/Cairo');
    expect(flights.insertMany).not.toHaveBeenCalled();
  });

  it('skips generation for past dates or identical airports', async () => {
    const flights = {
      countDocuments: jest.fn(),
      insertMany: jest.fn(),
    };
    const service = new FlightScheduleService(flights as never, makeAirlinesModel() as never, makeReferenceData());

    await service.ensureRouteDateFlights('CAI', 'CAI', '2027-05-01', 'Africa/Cairo');
    await service.ensureRouteDateFlights('CAI', 'DXB', '2020-01-01', 'Africa/Cairo');
    expect(flights.countDocuments).not.toHaveBeenCalled();
    expect(flights.insertMany).not.toHaveBeenCalled();
  });

  it('moves fares from day to day so the fare calendar is not flat', async () => {
    const lowestFare = async (date: string) => {
      const flights = { countDocuments: jest.fn().mockResolvedValue(0), insertMany: jest.fn().mockResolvedValue([]) };
      const service = new FlightScheduleService(flights as never, makeAirlinesModel() as never, makeReferenceData());
      await service.ensureRouteDateFlights('CAI', 'DXB', date, 'Africa/Cairo');
      const docs = flights.insertMany.mock.calls[0][0] as Array<{ cabins: Array<{ price: number }> }>;
      return Math.min(...docs.flatMap((doc) => doc.cabins.map((cabin) => cabin.price)));
    };

    expect(await lowestFare('2027-03-01')).not.toBe(await lowestFare('2027-03-05'));
  });

  it('marks holiday-generated flights and lifts their fares', async () => {
    const generated = async (date: string) => {
      const flights = { countDocuments: jest.fn().mockResolvedValue(0), insertMany: jest.fn().mockResolvedValue([]) };
      const service = new FlightScheduleService(flights as never, makeAirlinesModel() as never, makeReferenceData());
      await service.ensureRouteDateFlights('CAI', 'DXB', date, 'Africa/Cairo');
      const docs = flights.insertMany.mock.calls[0][0] as Array<{
        season?: string;
        cabins: Array<{ category: string; price: number }>;
      }>;
      return { docs, economy: docs[0].cabins.find((cabin) => cabin.category === 'Economy')?.price ?? 0 };
    };

    const newYear = await generated('2026-12-31');
    const quiet = await generated('2027-03-01');

    expect(newYear.docs[0].season).toBe('New Year peak');
    expect(quiet.docs[0].season).toBeUndefined();
    // Same route and same five slots: the New Year demand multiplier must win.
    expect(newYear.economy).toBeGreaterThan(quiet.economy * 1.2);
  });

  it('stops generating when DEMO_AUTO_FLIGHTS is false', async () => {
    process.env.DEMO_AUTO_FLIGHTS = 'false';
    try {
      const flights = { countDocuments: jest.fn(), insertMany: jest.fn() };
      const service = new FlightScheduleService(flights as never, makeAirlinesModel() as never, makeReferenceData());
      await service.ensureRouteDateFlights('CAI', 'DXB', '2027-05-01', 'Africa/Cairo');
      expect(flights.countDocuments).not.toHaveBeenCalled();
    } finally {
      delete process.env.DEMO_AUTO_FLIGHTS;
    }
  });
});
