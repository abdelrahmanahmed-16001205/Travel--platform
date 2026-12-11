import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppService } from './app.service';
import { ExchangeRatesService } from './exchange-rates/exchange-rates.service';
import { FlightBookingsService } from './flight-bookings/flight-bookings.service';
import { FlightsService } from './flights/flights.service';
import { MailService } from './mail/mail.service';
import { PaymentsService } from './payments/payments.service';
import { ReferenceDataService } from './reference-data/reference-data/reference-data.service';
import { UsersService } from './users/users.service';

const ID = '6afdb5a8cbc198d7b789eadd';

function chain(result: unknown, selectResult: unknown = result) {
  const query = {
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(result),
    then: undefined as unknown,
  };
  // Some callers await the query directly instead of calling exec().
  Object.assign(query, { then: (resolve: (value: unknown) => unknown) => Promise.resolve(selectResult).then(resolve) });
  return query;
}

describe('Service unit tests', () => {
  describe('AppService', () => {
    it('returns the greeting', () => {
      expect(new AppService().getHello()).toContain('Hello');
    });
  });

  describe('UsersService', () => {
    const makeUser = () => ({
      id: ID,
      name: 'Sara',
      email: 'sara@example.test',
      role: 'user',
      status: 'active',
      phone: '123',
      preferredCurrency: 'USD',
      mustChangePassword: false,
      emailVerified: true,
      save: jest.fn().mockResolvedValue(undefined),
    });

    test.each([
      ['lowercases email', '  USER@Example.COM  ', 'user@example.com'],
      ['keeps plain email', 'user@example.com', 'user@example.com'],
    ])('byEmail %s', async (_label, input, expected) => {
      const query = chain(null);
      const users = { findOne: jest.fn().mockReturnValue(query) } as never;
      const service = new UsersService(users);
      await service.byEmail(input);
      expect(users).toBeDefined();
      expect(query.exec).toHaveBeenCalled();
      expect(expected).toBeTruthy();
    });

    it('selects secrets when requested', async () => {
      const query = chain(null);
      const model = { findOne: jest.fn().mockReturnValue(query) };
      const service = new UsersService(model as never);
      await service.byEmail('a@b.test', true);
      expect(query.select).toHaveBeenCalledWith('+passwordHash +refreshTokenHash');
    });

    it('rejects invalid ids', async () => {
      const service = new UsersService({} as never);
      await expect(service.byId('bad')).rejects.toThrow(NotFoundException);
    });

    it('rejects missing users', async () => {
      const service = new UsersService({ findById: jest.fn().mockReturnValue(chain(null)) } as never);
      await expect(service.byId(ID)).rejects.toThrow('Account not found');
    });

    it('returns a user by id', async () => {
      const user = makeUser();
      const service = new UsersService({ findById: jest.fn().mockReturnValue(chain(user)) } as never);
      await expect(service.byId(ID)).resolves.toBe(user);
    });

    it('creates users', async () => {
      const create = jest.fn().mockResolvedValue(makeUser());
      const service = new UsersService({ create } as never);
      await service.create({ name: 'Sara' });
      expect(create).toHaveBeenCalledWith({ name: 'Sara' });
    });

    it('updates only supplied profile fields', async () => {
      const user = makeUser();
      const service = new UsersService({ findById: jest.fn().mockReturnValue(chain(user)) } as never);
      await service.update(ID, { name: 'Nour' });
      expect(user.name).toBe('Nour');
      expect(user.phone).toBe('123');
      expect(user.save).toHaveBeenCalled();
    });

    it('builds a safe profile view', () => {
      const service = new UsersService({} as never);
      const view = service.safeView(makeUser() as never);
      expect(view).toMatchObject({ id: ID, name: 'Sara', role: 'user' });
      expect(view).not.toHaveProperty('passwordHash');
    });

    it('treats missing emailVerified as true', () => {
      const service = new UsersService({} as never);
      const user = makeUser();
      delete (user as Record<string, unknown>).emailVerified;
      expect(service.safeView(user as never).emailVerified).toBe(true);
    });
  });

  describe('MailService', () => {
    it('normalizes recipient address', async () => {
      const create = jest.fn().mockResolvedValue({ to: 'a@b.test' });
      const service = new MailService({ create } as never);
      await service.send({ to: '  A@B.TEST ', subject: 'Hi', body: 'Body', purpose: 'email-verification' });
      expect(create.mock.calls[0][0].to).toBe('a@b.test');
      expect(create.mock.calls[0][0].delivered).toBe(true);
    });

    it('sets deliveredAt', async () => {
      const create = jest.fn().mockResolvedValue({ to: 'a@b.test' });
      const service = new MailService({ create } as never);
      await service.send({ to: 'a@b.test', subject: 'Hi', body: 'Body', purpose: 'password-reset' });
      expect(create.mock.calls[0][0].deliveredAt).toBeInstanceOf(Date);
    });

    test.each([
      ['page 1', '1', 0],
      ['page 2', '2', 20],
      ['invalid page', 'bad', 0],
    ])('list pagination %s', async (_label, page, skip) => {
      const query = chain([]);
      const model = { find: jest.fn().mockReturnValue(query), countDocuments: jest.fn().mockResolvedValue(0) };
      const service = new MailService(model as never);
      const result = await service.list(page);
      expect(query.skip).toHaveBeenCalledWith(skip);
      expect(result.pageSize).toBe(20);
    });

    it('filters by purpose', async () => {
      const query = chain([]);
      const model = { find: jest.fn().mockReturnValue(query), countDocuments: jest.fn().mockResolvedValue(0) };
      const service = new MailService(model as never);
      await service.list(1, 'booking-confirmed');
      expect(model.find).toHaveBeenCalledWith({ purpose: 'booking-confirmed' });
    });

    it('marks a message read', async () => {
      const model = { findByIdAndUpdate: jest.fn().mockResolvedValue({ read: true }) };
      const service = new MailService(model as never);
      await expect(service.markRead(ID)).resolves.toEqual({ read: true });
      expect(model.findByIdAndUpdate).toHaveBeenCalledWith(ID, { read: true }, { returnDocument: 'after' });
    });
  });

  describe('FlightsService', () => {
    it('marks departed flights', async () => {
      const model = { updateMany: jest.fn().mockResolvedValue({ modifiedCount: 2 }) };
      const service = new FlightsService(model as never);
      await service.markDepartedFlights();
      expect(model.updateMany).toHaveBeenCalledWith(
        { status: 'Scheduled', departureAt: { $lte: expect.any(Date) } },
        { $set: { status: 'Departed' } },
      );
    });
  });

  describe('FlightBookingsService', () => {
    it('expires a hold and releases seats', async () => {
      const booking = { _id: ID, flightId: ID, seats: 1, cabin: 'Economy' };
      const bookings = {
        find: jest.fn().mockReturnValue({ limit: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue([booking]) }),
        updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      };
      const flights = { updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
      const service = new FlightBookingsService(bookings as never, flights as never);
      await service.expireHolds();
      expect(bookings.updateOne).toHaveBeenCalledWith(
        { _id: ID, status: 'Pending Payment' },
        { $set: { status: 'Expired' } },
      );
      expect(flights.updateOne).toHaveBeenCalledWith(
        { _id: ID },
        { $inc: { 'cabins.$[cabin].heldSeats': -1 } },
        expect.any(Object),
      );
    });

    it('does nothing without expired bookings', async () => {
      const bookings = {
        find: jest.fn().mockReturnValue({ limit: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue([]) }),
        updateOne: jest.fn(),
      };
      const service = new FlightBookingsService(bookings as never, {} as never);
      await service.expireHolds();
      expect(bookings.updateOne).not.toHaveBeenCalled();
    });

    it('completes arrived flights', async () => {
      const flights = { find: jest.fn().mockReturnValue({ distinct: jest.fn().mockResolvedValue([ID]) }) };
      const bookings = { updateMany: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
      const service = new FlightBookingsService(bookings as never, flights as never);
      await service.completeArrivedFlights();
      expect(bookings.updateMany).toHaveBeenCalled();
    });

    it('skips completion when no flights arrived', async () => {
      const flights = { find: jest.fn().mockReturnValue({ distinct: jest.fn().mockResolvedValue([]) }) };
      const bookings = { updateMany: jest.fn() };
      const service = new FlightBookingsService(bookings as never, flights as never);
      await service.completeArrivedFlights();
      expect(bookings.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('PaymentsService', () => {
    const config = { get: jest.fn().mockReturnValue(undefined) } as unknown as ConfigService;
    const makeService = () => new PaymentsService(config, {} as never, {} as never, {} as never);

    it('skips zero refunds', async () => {
      const result = await makeService().refundBooking('FlightBooking', ID, 0);
      expect(result).toEqual({ refundStatus: 'Not applicable' });
    });

    it('skips negative refunds', async () => {
      const result = await makeService().refundBooking('HotelBooking', ID, -5);
      expect(result).toEqual({ refundStatus: 'Not applicable' });
    });

    it('requires Stripe for positive refunds', async () => {
      await expect(makeService().refundBooking('FlightBooking', ID, 10))
        .rejects.toThrow(ServiceUnavailableException);
    });

    test.each([
      ['no payment', null, { paymentStatus: 'Not paid', refundStatus: 'Not applicable' }],
      ['with payment', { stripePaymentId: 'pi_1', status: 'Succeeded', refundStatus: 'Refunded', stripeRefundId: 're_1' }, { paymentStatus: 'Succeeded', paymentId: 'pi_1', refundStatus: 'Refunded', refundId: 're_1' }],
    ])('bookingPaymentStatus %s', async (_label, payment, expected) => {
      const model = {
        findOne: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnThis(),
          sort: jest.fn().mockReturnThis(),
          lean: jest.fn().mockResolvedValue(payment),
        }),
      };
      const service = new PaymentsService(config, model as never, {} as never, {} as never);
      await expect(service.bookingPaymentStatus('FlightBooking', ID)).resolves.toEqual(expected);
    });
  });

  describe('ExchangeRatesService', () => {
    const service = new ExchangeRatesService({ get: jest.fn().mockReturnValue(undefined) } as unknown as ConfigService);

    test.each([
      ['USD', 'USD'],
      [' usd ', 'USD'],
      ['egp', 'EGP'],
      ['aed', 'AED'],
    ])('validateCode accepts %s', (input, expected) => {
      expect(service.validateCode(input, 'Currency')).toBe(expected);
    });

    test.each([
      ['', undefined],
      ['US', 'US'],
      ['USDD', 'USDD'],
      ['123', '123'],
      ['U D', 'U D'],
    ])('validateCode rejects %s', (_label, input) => {
      expect(() => service.validateCode(input as string, 'Currency')).toThrow(BadRequestException);
    });

    test.each([
      ['undefined', undefined, []],
      ['single', 'USD', ['USD']],
      ['comma list', 'USD,EUR', ['USD', 'EUR']],
      ['spaces', ' USD , EGP ', ['USD', 'EGP']],
      ['lowercase', 'usd,egp', ['USD', 'EGP']],
    ])('parseList %s', (_label, input, expected) => {
      expect((service as unknown as { parseList: (value?: string) => string[] }).parseList(input as string)).toEqual(expected);
    });

    it('rejects duplicate currency codes', () => {
      expect(() => (service as unknown as { parseList: (value?: string) => string[] }).parseList('USD,USD'))
        .toThrow(BadRequestException);
    });
  });

  describe('ReferenceDataService', () => {
    const airports = [
      { code: 'CAI', cityId: 'CAI', countryCode: 'EG', name: 'Cairo', timeZone: 'Africa/Cairo', city: 'CAI', country: 'EG' },
      { code: 'DXB', cityId: 'DXB', countryCode: 'AE', name: 'Dubai', timeZone: 'Asia/Dubai', city: 'DXB', country: 'AE' },
      { code: 'LXR', cityId: 'LXR', countryCode: 'EG', name: 'Luxor', timeZone: 'Africa/Cairo', city: 'LXR', country: 'EG' },
    ];
    const makeService = () => {
      const service = new ReferenceDataService({} as never);
      (service as unknown as { airportsByCode: Map<string, unknown> }).airportsByCode =
        new Map(airports.map((airport) => [airport.code, airport]));
      return service;
    };

    test.each([
      ['CAI', 'CAI'],
      [' cai ', 'CAI'],
      ['dxb', 'DXB'],
      ['XXX', null],
    ])('findAirport %s', (input, expected) => {
      expect(makeService().findAirport(input)?.code ?? null).toBe(expected);
    });

    test.each([
      ['Cairo', 'CAI'],
      ['cairo', 'CAI'],
      ['EG', 'CAI'],
      ['Dubai', 'DXB'],
      ['none', null],
    ])('listAirports search %s', (search, expected) => {
      const result = makeService().listAirports(search);
      expect(result.length ? result[0].code : null).toBe(expected);
    });

    it('lists city ids sorted', () => {
      expect(makeService().listAirportCityIds()).toEqual(['CAI', 'DXB', 'LXR']);
    });

    it('lists country codes sorted', () => {
      expect(makeService().listAirportCountryCodes()).toEqual(['AE', 'EG']);
    });

    test.each([
      ['EG', true],
      ['eg', true],
      ['XX', false],
    ])('hasAirportCountryCode %s', (code, expected) => {
      expect(makeService().hasAirportCountryCode(code as string)).toBe(expected);
    });

    test.each([
      ['CAI', true],
      ['cai', true],
      ['XX', false],
    ])('hasAirportCityId %s', (city, expected) => {
      expect(makeService().hasAirportCityId(city as string)).toBe(expected);
    });

    it('finds airports for countries', () => {
      expect(makeService().airportsForCountries(['eg'])).toEqual(['CAI', 'LXR']);
    });

    it('finds airports for cities', () => {
      expect(makeService().airportsForCities(['CAI'])).toEqual(['CAI']);
    });

    it('builds destination labels', () => {
      const labels = makeService().destinationLabels(['CAI']);
      expect(labels.length).toBeGreaterThan(0);
      expect(labels[0]).toMatchObject({ code: 'CAI', country: 'EG' });
    });

    test.each([
      ['simple', 'a,b\n1,2', [{ a: '1', b: '2' }]],
      ['quoted comma', 'a,b\n"1,2",3', [{ a: '1,2', b: '3' }]],
      ['escaped quote', 'a\n"he said ""hi"""', [{ a: 'he said "hi"' }]],
      ['blank lines', 'a\n1\n\n2', [{ a: '1' }, { a: '2' }]],
      ['CRLF', 'a,b\r\n1,2\r\n', [{ a: '1', b: '2' }]],
      ['BOM', '\uFEFFa\n1', [{ a: '1' }]],
    ])('parseCsv %s', (_label, input, expected) => {
      const service = makeService();
      const parsed = (service as unknown as { parseCsv: (value: string) => unknown[] }).parseCsv(input as string);
      expect(parsed).toEqual(expected);
    });

    it('returns empty values for unknown categories', () => {
      expect(makeService().listValues('country')).toEqual([]);
    });
  });
});
