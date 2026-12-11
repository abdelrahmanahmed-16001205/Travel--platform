import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Airline } from '../airlines/airline.schema';
import { ReferenceDataService } from '../reference-data/reference-data/reference-data.service';
import { Flight } from './flight.schema';
import { holidayPricing } from './holiday-pricing';

const SEED_AIRLINES = [
  {
    name: 'SkyHorizon Airways',
    code: 'SH',
    logoUrl: '',
    active: true,
    baggagePolicy: {
      freeBags: 1,
      bagWeightKg: 23,
      extraBagPrice: 35,
      maxExtraBags: 3,
      notes: 'Includes 1 cabin carry-on (8kg) and checked allowance per fare class.',
    },
    cancellationPolicy: [
      { daysBefore: 14, refundPercent: 100 },
      { daysBefore: 3, refundPercent: 50 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  },
  {
    name: 'Nile Meridian',
    code: 'NM',
    logoUrl: '',
    active: true,
    baggagePolicy: {
      freeBags: 1,
      bagWeightKg: 23,
      extraBagPrice: 30,
      maxExtraBags: 3,
      notes: 'Complimentary meals and 23kg checked luggage on all international legs.',
    },
    cancellationPolicy: [
      { daysBefore: 10, refundPercent: 100 },
      { daysBefore: 2, refundPercent: 50 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  },
  {
    name: 'Crescent Wings',
    code: 'CW',
    logoUrl: '',
    active: true,
    baggagePolicy: {
      freeBags: 2,
      bagWeightKg: 23,
      extraBagPrice: 40,
      maxExtraBags: 3,
      notes: 'Generous 2-piece baggage allowance and priority boarding for Business & First.',
    },
    cancellationPolicy: [
      { daysBefore: 14, refundPercent: 100 },
      { daysBefore: 5, refundPercent: 60 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  },
  {
    name: 'EuroVibe Jet',
    code: 'EV',
    logoUrl: '',
    active: true,
    baggagePolicy: {
      freeBags: 1,
      bagWeightKg: 20,
      extraBagPrice: 32,
      maxExtraBags: 2,
      notes: 'Express boarding with high-speed cabin Wi-Fi on every aircraft.',
    },
    cancellationPolicy: [
      { daysBefore: 7, refundPercent: 100 },
      { daysBefore: 1, refundPercent: 50 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  },
  {
    name: 'Pacific Star',
    code: 'PS',
    logoUrl: '',
    active: true,
    baggagePolicy: {
      freeBags: 2,
      bagWeightKg: 25,
      extraBagPrice: 45,
      maxExtraBags: 4,
      notes: 'Long-haul comfort suites with flat-bed Business and First Class cabins.',
    },
    cancellationPolicy: [
      { daysBefore: 14, refundPercent: 100 },
      { daysBefore: 3, refundPercent: 75 },
      { daysBefore: 0, refundPercent: 0 },
    ],
  },
];

// Broad demo coverage across every airport country, while preserving two
// intentional no-direct-service country pairs for each origin country.
const EVALUATION_ROUTE_EXCLUSIONS: Record<string, string[]> = {
  EG: ['JP', 'AU'],
  AE: ['US', 'CA'],
  GB: ['JP', 'SG'],
  US: ['QA', 'SA'],
  FR: ['AU', 'CA'],
  JP: ['EG', 'SA'],
  SA: ['CA', 'SG'],
  DE: ['AU', 'QA'],
  QA: ['GB', 'ES'],
  TR: ['US', 'AU'],
  IT: ['JP', 'CA'],
  ES: ['SA', 'SG'],
  CA: ['JP', 'QA'],
  SG: ['DE', 'GB'],
  AU: ['EG', 'AE'],
};
const EVALUATION_NETWORK_COUNTRIES = new Set(Object.keys(EVALUATION_ROUTE_EXCLUSIONS));

function localTimeToUtc(value: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return new Date(value);
  const [, year, month, day, hour, minute, second = '0'] = match;
  const localAsUtc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(localAsUtc));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const zoneAsUtc = Date.UTC(+values.year, +values.month - 1, +values.day, +values.hour, +values.minute, +values.second);
  return new Date(localAsUtc - (zoneAsUtc - localAsUtc));
}

function hashRoute(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function distanceKm(a: { latitude?: number; longitude?: number } | null, b: { latitude?: number; longitude?: number } | null): number {
  if (a?.latitude === undefined || a.longitude === undefined || b?.latitude === undefined || b.longitude === undefined) return 2200;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.max(350, Math.round(6371 * 2 * Math.asin(Math.sqrt(h))));
}

@Injectable()
export class FlightScheduleService implements OnModuleInit {
  private readonly logger = new Logger(FlightScheduleService.name);
  private airlinesEnsured = false;

  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    private readonly referenceData: ReferenceDataService,
  ) {}

  async onModuleInit() {
    await this.ensureSeedAirlines();
  }

  async ensureSeedAirlines() {    if (this.airlinesEnsured) return;
    try {
      await Promise.all(
        SEED_AIRLINES.map((airline) =>
          this.airlines.updateOne(
            { code: airline.code },
            { $setOnInsert: airline },
            { upsert: true },
          ),
        ),
      );
      this.airlinesEnsured = true;
    } catch (err) {
      this.logger.warn(`Could not seed default airlines: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * DEMO_AUTO_FLIGHTS supports:
   * - false: seeded flights only
   * - network: generate routes across all evaluation countries, except the
   *   two intentional no-direct-service destinations for each origin
   * - true: generate for every reference-data airport pair
   */
  private autoFlightsEnabled(): boolean {
    const flag = process.env.DEMO_AUTO_FLIGHTS?.trim().toLowerCase();
    if (flag) return !['false', '0', 'off'].includes(flag);
    return process.env.NODE_ENV !== 'production';
  }

  /**
   * Ensures every route between any two airports has varied-timing scheduled flights
   * on the requested date (for today and any future date).
   */
  async ensureRouteDateFlights(fromCode: string, toCode: string, date: string, timeZone: string): Promise<void> {
    if (!this.autoFlightsEnabled()) return;
    const from = fromCode.trim().toUpperCase();
    const to = toCode.trim().toUpperCase();
    if (!from || !to || from === to) return;
    const origin = this.referenceData.findAirport(from);
    const destination = this.referenceData.findAirport(to);
    if (!origin || !destination) return;
    const flightMode = process.env.DEMO_AUTO_FLIGHTS?.trim().toLowerCase();
    if (
      flightMode === 'network' &&
      (!EVALUATION_NETWORK_COUNTRIES.has(origin.countryCode?.toUpperCase() ?? '') ||
        !EVALUATION_NETWORK_COUNTRIES.has(destination.countryCode?.toUpperCase() ?? '') ||
        (EVALUATION_ROUTE_EXCLUSIONS[origin.countryCode?.toUpperCase() ?? ''] ?? [])
          .includes(destination.countryCode?.toUpperCase() ?? ''))
    ) {
      return;
    }
    const emptyRoute = process.env.DEMO_EMPTY_ROUTE?.trim().toUpperCase();
    if (emptyRoute && emptyRoute === `${from}-${to}@${date}`.toUpperCase()) return;

    const nextDate = new Date(`${date}T00:00:00.000Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const start = localTimeToUtc(`${date}T00:00`, timeZone);
    const end = localTimeToUtc(`${nextDate.toISOString().slice(0, 10)}T00:00`, timeZone);
    const now = new Date();
    if (end <= now) return;

    const existingQuery = {
      departureAirport: from,
      arrivalAirport: to,
      departureAt: { $gte: start, $lt: end },
      status: 'Scheduled',
    };
    const existingCount = await this.flights.countDocuments(existingQuery);
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    // Recurring weekly demand profile. Each seven-day window includes a
    // one-flight day and two-flight days as well as busier four-flight days.
    const dailyTargets = [2, 4, 1, 3, 2, 4, 3]; // Sun..Sat
    const dailyTarget = dailyTargets[weekday];
    if (existingCount >= dailyTarget) return;

    await this.ensureSeedAirlines();
    const activeAirlines = await this.airlines.find({ active: true }).sort({ code: 1 }).lean();
    if (!activeAirlines.length) return;

    const km = distanceKm(origin, destination);
    const baseDurationMins = Math.min(930, Math.max(75, Math.round(45 + (km / 820) * 60)));
    const routeHash = hashRoute(`${from}-${to}-${date}`);
    const pairHash = hashRoute(`${from}-${to}`);
    // Deterministic day-to-day fare movement so the calendar shows real variety,
    // with a weekend premium and a holiday/season demand multiplier.
    const weekendBump = weekday === 0 || weekday === 5 || weekday === 6 ? 0.08 : 0;
    const holiday = holidayPricing(date, [origin.countryCode, destination.countryCode]);
    const dateMultiplier = (0.9 + (hashRoute(date) % 21) / 100 + weekendBump) * holiday.multiplier;

    const departureHours = [5, 8, 11, 14, 17, 20, 23];
    const fareMultipliers = [0.88, 1.0, 1.12, 0.96, 1.06, 0.92, 1.03];
    const durationOffsets = [-5, 0, 10, -5, 5, -10, 0];
    const firstSlot = routeHash % departureHours.length;
    const slots = Array.from({ length: dailyTarget }, (_, index) => {
      const slotIdx = (firstSlot + index * 2) % departureHours.length;
      return {
        hour: departureHours[slotIdx],
        min: 10 + (hashRoute(`${from}-${to}-${date}-${slotIdx}`) % 5) * 10,
        mult: fareMultipliers[slotIdx],
        durOffset: durationOffsets[slotIdx],
        slotIdx,
      };
    });

    const minFutureTime = new Date(now.getTime() + 15 * 60_000);
    const candidateDepartures: Array<{ departureAt: Date; slotIdx: number; mult: number; durOffset: number }> = [];

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const hh = String(slot.hour).padStart(2, '0');
      const mm = String(slot.min).padStart(2, '0');
      const dep = localTimeToUtc(`${date}T${hh}:${mm}`, timeZone);
      if (dep > minFutureTime && dep >= start && dep < end) {
        candidateDepartures.push({ departureAt: dep, slotIdx: slot.slotIdx, mult: slot.mult, durOffset: slot.durOffset });
      }
    }

    // If the user searches late on "today", ensure at least near-term flights before local midnight
    if (candidateDepartures.length === 0 && minFutureTime < end) {
      for (const offsetMins of [45, 110]) {
        const dep = new Date(Math.ceil((now.getTime() + offsetMins * 60_000) / 300_000) * 300_000);
        if (dep < end) {
          candidateDepartures.push({ departureAt: dep, slotIdx: offsetMins, mult: 1.04, durOffset: 0 });
        }
      }
    }

    if (candidateDepartures.length === 0) return;

    const basePrice = Math.max(95, Math.round((85 + km * 0.082) / 5) * 5);
    const docs = candidateDepartures.slice(0, Math.max(0, dailyTarget - existingCount)).map((slot, index) => {
      const airline = activeAirlines[(pairHash + slot.slotIdx + index) % activeAirlines.length];
      const flightNumNumeric = 100 + ((pairHash + slot.slotIdx * 37 + index * 13) % 890);
      const flightNumber = `${airline.code}${flightNumNumeric}`;
      const durationMins = Math.max(60, baseDurationMins + slot.durOffset);
      const arrivalAt = new Date(slot.departureAt.getTime() + durationMins * 60_000);
      const econPrice = Math.round((basePrice * slot.mult * dateMultiplier) / 5) * 5;
      const premPrice = Math.round((econPrice * 1.55) / 5) * 5;
      const bizPrice = Math.round((econPrice * 2.85) / 5) * 5;
      const firstPrice = Math.round((econPrice * 4.5) / 5) * 5;
      const freeBags = airline.baggagePolicy?.freeBags ?? 1;
      const bagWeightKg = airline.baggagePolicy?.bagWeightKg ?? 23;

      return {
        airlineId: airline._id,
        flightNumber,
        departureAirport: from,
        arrivalAirport: to,
        departureAt: slot.departureAt,
        arrivalAt,
        status: 'Scheduled',
        season: holiday.label,
        extraBagPrice: airline.baggagePolicy?.extraBagPrice ?? 35,
        maxExtraBags: airline.baggagePolicy?.maxExtraBags ?? 3,
        cancellationTiers: airline.cancellationPolicy?.length
          ? airline.cancellationPolicy
          : [
              { daysBefore: 14, refundPercent: 100 },
              { daysBefore: 3, refundPercent: 50 },
              { daysBefore: 0, refundPercent: 0 },
            ],
        cabins: [
          {
            category: 'First',
            seats: 12,
            bookedSeats: 0,
            heldSeats: 0,
            price: firstPrice,
            freeBags: Math.max(2, freeBags + 1),
            bagWeightKg: 32,
          },
          {
            category: 'Business',
            seats: 18,
            bookedSeats: 0,
            heldSeats: 0,
            price: bizPrice,
            freeBags: Math.max(2, freeBags + 1),
            bagWeightKg: 32,
          },
          {
            category: 'Premium Economy',
            seats: 24,
            bookedSeats: 0,
            heldSeats: 0,
            price: premPrice,
            freeBags: Math.max(1, freeBags),
            bagWeightKg,
          },
          {
            category: 'Economy',
            seats: 60,
            bookedSeats: 0,
            heldSeats: 0,
            price: econPrice,
            freeBags,
            bagWeightKg,
          },
        ],
      };
    });

    try {
      await this.flights.insertMany(docs, { ordered: false });
    } catch (err: unknown) {
      // Ignore duplicate key errors (code 11000) under concurrent search requests.
      const code = (err as { code?: number })?.code;
      if (code !== 11000 && !(err instanceof Error && err.message.includes('E11000'))) {
        this.logger.warn(`Flight generation partial error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
}
