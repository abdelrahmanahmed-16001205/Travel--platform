/**
 * Evaluation seed for the Travel Platform.
 *
 * Creates the complete Seed List from the evaluation workbook against whatever
 * database MONGODB_URI points at (local MongoDB or Atlas). Every record uses a
 * deterministic _id, so re-running the script updates instead of duplicating.
 *
 * Usage (from backend/):
 *   node scripts/seed-evaluation.mjs --reset --date 2026-12-15
 *   node scripts/seed-evaluation.mjs --reset --date 2026-12-15 --stripe
 *
 * Re-apply volatile evidence right before the evaluation slot:
 *   node scripts/seed-evaluation.mjs --reapply lock
 *   node scripts/seed-evaluation.mjs --reapply hold
 *   node scripts/seed-evaluation.mjs --reapply session
 *
 * Accounts use password TravelPass123! (admin: AdminPass123!).
 */
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const REAPPLY = option('--reapply', '');
const RESET = flag('--reset');
const USE_STRIPE = flag('--stripe');
const DATE = option('--date', new Date().toISOString().slice(0, 10));

if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE)) {
  console.error('Pass --date YYYY-MM-DD (the evaluation day).');
  process.exit(1);
}

const PASSWORD = 'TravelPass123!';
const ADMIN_PASSWORD = 'AdminPass123!';
const D = new Date(`${DATE}T00:00:00.000Z`);

const day = (offset, hour = 0, minute = 0) => {
  const value = new Date(D);
  value.setUTCDate(value.getUTCDate() + offset);
  value.setUTCHours(hour, minute, 0, 0);
  return value;
};
const dayKey = (offset) => day(offset).toISOString().slice(0, 10);
const minutes = (value) => new Date(Date.now() + value * 60 * 1000);

/** Deterministic ObjectId from a stable seed key. */
const oid = (key) => new mongoose.Types.ObjectId(
  crypto.createHash('sha1').update(`travel-evaluation:${key}`).digest('hex').slice(0, 24),
);

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set. Put the shared Atlas URI in backend/.env.');
  process.exit(1);
}
if (uri.startsWith('mongodb://127.0.0.1') || uri.startsWith('mongodb://localhost')) {
  console.warn('! MONGODB_URI points at the local database, not the shared Atlas cluster.');
}

const connection = await mongoose.createConnection(uri).asPromise();
const db = connection.db;
const c = (name) => db.collection(name);

let stripe = null;
if (USE_STRIPE) {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    console.error('--stripe needs STRIPE_SECRET_KEY in backend/.env.');
    process.exit(1);
  }
  const { default: Stripe } = await import('stripe');
  stripe = new Stripe(secret);
}

const warnings = [];
const say = (message) => console.log(message);

/* ------------------------------------------------------------------ */
/* Clean slate                                                         */
/* ------------------------------------------------------------------ */

const DATA_COLLECTIONS = [
  'users', 'airlines', 'flights', 'hotels', 'flightbookings', 'hotelbookings',
  'payments', 'itineraries', 'posts', 'reviews', 'reports', 'notifications',
  'auditlogs', 'fxratecaches', 'favourites', 'mailmessages',
];

if (RESET) {
  for (const name of DATA_COLLECTIONS) {
    const result = await c(name).deleteMany({});
    say(`cleared ${name}: ${result.deletedCount}`);
  }
}

/* ------------------------------------------------------------------ */
/* Re-apply volatile evidence only                                     */
/* ------------------------------------------------------------------ */

if (REAPPLY) {
  if (REAPPLY === 'lock') {
    await c('users').updateOne(
      { _id: oid('U4') },
      { $set: { failedLoginAttempts: 5, lockUntil: minutes(15), updatedAt: new Date() } },
    );
    say('U4 locked for 15 minutes.');
  } else if (REAPPLY === 'hold') {
    await c('flightbookings').deleteOne({ reference: 'HOLD-F5' });
    await c('flights').updateOne({ _id: oid('F5') }, { $set: { 'cabins.$[cabin].heldSeats': 1 } }, {
      arrayFilters: [{ 'cabin.category': 'Economy' }],
    });
    await c('flightbookings').insertOne({
      _id: oid('HOLD-F5'),
      reference: 'HOLD-F5',
      userId: oid('U2'),
      flightId: oid('F5'),
      cabin: 'Economy',
      seats: 1,
      total: 1000,
      status: 'Pending Payment',
      holdExpiresAt: minutes(10),
      passengers: [{
        fullName: 'Passenger U2-1',
        dateOfBirth: new Date('1992-04-12T00:00:00.000Z'),
        passportNumber: 'P00000001',
        type: 'adult',
        extraBags: 0,
        extraBagWeightKg: 0,
      }],
      seatNumbers: [],
      policiesAccepted: true,
      policiesAcceptedAt: new Date(),
      segments: [{ flightId: oid('F5'), cabin: 'Economy', seats: 1, total: 1000, seatNumbers: [] }],
      createdAt: new Date(),
      updatedAt: new Date(),
      __v: 0,
    });
    say('HOLD-F5 pending hold created (expires in 10 minutes).');
  } else if (REAPPLY === 'session') {
    const { default: jwt } = await import('jsonwebtoken');
    const refreshToken = jwt.sign(
      { sub: String(oid('U2')), role: 'user', mustChangePassword: false },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' },
    );
    await c('users').updateOne(
      { _id: oid('U2') },
      {
        $set: {
          refreshTokenHash: bcrypt.hashSync(refreshToken, 12),
          lastActivityAt: new Date(Date.now() - 31 * 60 * 1000),
        },
      },
    );
    const runtimeDir = path.join(process.cwd(), 'seed-data', 'runtime');
    fs.mkdirSync(runtimeDir, { recursive: true });
    const file = path.join(runtimeDir, 's1-refresh-token.txt');
    fs.writeFileSync(file, `${refreshToken}\n`, 'utf8');
    say(`S1 prepared: U2 refresh token is 31 minutes idle (expired session).`);
    say(`Token written to ${file} (cookie name: refresh_token).`);
  } else {
    console.error('Unknown --reapply value. Use hold, lock or session.');
  }
  await connection.close();
  process.exit(0);
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

const passwordHash = await bcrypt.hash(PASSWORD, 12);
const adminHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

const USERS = [
  ['A1', 'Platform Admin', 'admin@example.test', 'admin', 'active'],
  ['U1', 'Mariam Hassan', 'mariam@example.test', 'user', 'active'],
  ['U2', 'Omar Elsayed', 'omar@example.test', 'user', 'active'],
  ['U3', 'Suspended Sam', 'suspended@example.test', 'user', 'suspended'],
  ['U4', 'Locked Layla', 'locked@example.test', 'user', 'active'],
  ['U5', 'Disposable Dina', 'disposable@example.test', 'user', 'active'],
  ['U6', 'Suspended Traveler', 'suspendme@example.test', 'user', 'active'],
  ['U7', 'Reset Target', 'resetme@example.test', 'user', 'active'],
  ['M1', 'Airline Moderator One', 'airline1@example.test', 'airline_moderator', 'active'],
  ['M2', 'Airline Moderator Two', 'airline2@example.test', 'airline_moderator', 'active'],
  ['M3', 'Hotel Moderator One', 'hotel1@example.test', 'hotel_moderator', 'active'],
  ['M4', 'Hotel Moderator Two', 'hotel2@example.test', 'hotel_moderator', 'active'],
  ['M5', 'Airline Moderator Four', 'airline4@example.test', 'airline_moderator', 'active'],
  // Community members used for reviews, likes and comments.
  ...Array.from({ length: 12 }, (_, index) => {
    const number = index + 8;
    return [`U${number}`, `Community Member ${number}`, `member${number}@example.test`, 'user', 'active'];
  }),
];

const userDocs = USERS.map(([key, name, email, role, status]) => ({
  _id: oid(key),
  name,
  email,
  passwordHash: key === 'A1' ? adminHash : passwordHash,
  mustChangePassword: false,
  termsAccepted: true,
  emailVerified: true,
  phone: '',
  role,
  status,
  failedLoginAttempts: key === 'U4' ? 5 : 0,
  ...(key === 'U4' ? { lockUntil: minutes(15) } : {}),
  preferredCurrency: 'EGP',
  createdAt: day(-60),
  updatedAt: new Date(),
  __v: 0,
}));

await c('users').bulkWrite(userDocs.map((doc) => ({
  replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
})), { ordered: false });
say(`users: ${userDocs.length}`);

/* ------------------------------------------------------------------ */
/* Reference airports (loaded from the official dataset at startup)     */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Airlines                                                            */
/* ------------------------------------------------------------------ */

const AIRLINES = [
  {
    _id: oid('AL1'), name: 'EgyptAir Evaluation', code: 'MS', logoUrl: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=256&q=80',
    ownerId: oid('M1'), active: true,
    baggagePolicy: { freeBags: 1, bagWeightKg: 23, extraBagPrice: 200, maxExtraBags: 2, notes: 'One free 23 kg checked bag; extra bags 200 EGP each.' },
    cancellationPolicy: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 1, refundPercent: 20 }],
  },
  {
    _id: oid('AL2'), name: 'Nile Wings', code: 'NE', logoUrl: 'https://images.unsplash.com/photo-1540339832862-474599807836?w=256&q=80',
    ownerId: oid('M2'), active: true,
    baggagePolicy: { freeBags: 1, bagWeightKg: 23, extraBagPrice: 150, maxExtraBags: 2, notes: '' },
    cancellationPolicy: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 1, refundPercent: 20 }],
  },
  {
    _id: oid('AL4'), name: 'Sahara Air', code: 'SM', logoUrl: 'https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=256&q=80',
    ownerId: oid('M5'), active: true,
    baggagePolicy: { freeBags: 1, bagWeightKg: 20, extraBagPrice: 100, maxExtraBags: 2, notes: '' },
    cancellationPolicy: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 1, refundPercent: 20 }],
  },
];

for (const airline of AIRLINES) {
  await c('airlines').replaceOne({ _id: airline._id }, { ...airline, createdAt: day(-90), updatedAt: new Date(), __v: 0 }, { upsert: true });
}
await c('users').updateOne({ _id: oid('M1') }, { $set: { assignedProviderId: oid('AL1') } });
await c('users').updateOne({ _id: oid('M2') }, { $set: { assignedProviderId: oid('AL2') } });
await c('users').updateOne({ _id: oid('M5') }, { $set: { assignedProviderId: oid('AL4') } });
say(`airlines: ${AIRLINES.length}`);

/* ------------------------------------------------------------------ */
/* Flights                                                             */
/* ------------------------------------------------------------------ */

const cabin = (category, seats, price, booked = 0, held = 0, freeBags = 1, bagWeightKg = 23) => ({
  category, seats, bookedSeats: booked, heldSeats: held, price, freeBags, bagWeightKg,
});

const FLIGHTS = [
  {
    _id: oid('F1'), airlineId: oid('AL1'), flightNumber: 'MS101', departureAirport: 'CAI', arrivalAirport: 'LXR',
    departureAt: day(5, 9), arrivalAt: day(5, 10, 10), status: 'Scheduled',
    cabins: [cabin('Economy', 20, 1000), cabin('Business', 6, 2000)],
  },
  {
    _id: oid('F2'), airlineId: oid('AL1'), flightNumber: 'MS102', departureAirport: 'LXR', arrivalAirport: 'CAI',
    departureAt: day(9, 12), arrivalAt: day(9, 13, 10), status: 'Scheduled',
    cabins: [cabin('Economy', 20, 1000), cabin('Business', 6, 2000)],
  },
  {
    _id: oid('F3'), airlineId: oid('AL1'), flightNumber: 'MS103', departureAirport: 'CAI', arrivalAirport: 'FRA',
    departureAt: day(11, 8), arrivalAt: day(11, 12, 30), status: 'Scheduled',
    cabins: [cabin('Economy', 1, 4800), cabin('Business', 4, 9000)],
  },
  {
    _id: oid('F4'), airlineId: oid('AL1'), flightNumber: 'MS104', departureAirport: 'CAI', arrivalAirport: 'DXB',
    departureAt: day(5, 14), arrivalAt: day(5, 17, 30), status: 'Scheduled',
    cabins: [cabin('Economy', 20, 1000, 2), cabin('Business', 6, 3200)],
  },
  {
    _id: oid('F5'), airlineId: oid('AL1'), flightNumber: 'MS105', departureAirport: 'CAI', arrivalAirport: 'RUH',
    departureAt: day(6, 9), arrivalAt: day(6, 12), status: 'Scheduled',
    cabins: [cabin('Economy', 20, 1000, 1, 1), cabin('Business', 6, 3000)],
  },
  {
    _id: oid('F6'), airlineId: oid('AL1'), flightNumber: 'MS106', departureAirport: 'CAI', arrivalAirport: 'DXB',
    departureAt: day(-3, 8), arrivalAt: day(-3, 11, 30), status: 'Departed',
    cabins: [cabin('Economy', 20, 1000, 1), cabin('Business', 6, 3200)],
  },
  {
    _id: oid('F7'), airlineId: oid('AL1'), flightNumber: 'MS107', departureAirport: 'LHR', arrivalAirport: 'JFK',
    departureAt: day(7, 11), arrivalAt: day(7, 19, 10), status: 'Scheduled',
    cabins: [cabin('Economy', 30, 12000), cabin('Business', 8, 30000)],
  },
  {
    _id: oid('F8'), airlineId: oid('AL2'), flightNumber: 'NE201', departureAirport: 'CDG', arrivalAirport: 'FRA',
    departureAt: day(6, 10), arrivalAt: day(6, 11, 20), status: 'Scheduled',
    cabins: [cabin('Economy', 24, 2500), cabin('Business', 6, 6000)],
  },
  {
    _id: oid('F9'), airlineId: oid('AL4'), flightNumber: 'SM301', departureAirport: 'RUH', arrivalAirport: 'CAI',
    departureAt: day(10, 15), arrivalAt: day(10, 18), status: 'Scheduled',
    cabins: [cabin('Economy', 24, 5000, 1), cabin('Business', 6, 11000)],
  },
  {
    _id: oid('F10'), airlineId: oid('AL2'), flightNumber: 'NE210', departureAirport: 'DXB', arrivalAirport: 'CAI',
    departureAt: day(5, 7), arrivalAt: day(5, 9, 45), status: 'Scheduled',
    cabins: [cabin('Economy', 24, 4200), cabin('Business', 6, 9500)],
  },
  {
    _id: oid('F11'), airlineId: oid('AL2'), flightNumber: 'NE211', departureAirport: 'CAI', arrivalAirport: 'DXB',
    departureAt: day(8, 17), arrivalAt: day(8, 20, 45), status: 'Scheduled',
    cabins: [cabin('Economy', 24, 4200), cabin('Business', 6, 9500)],
  },
];

for (const flight of FLIGHTS) {
  await c('flights').replaceOne(
    { _id: flight._id },
    {
      ...flight,
      extraBagPrice: 200,
      maxExtraBags: 2,
      cancellationTiers: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 1, refundPercent: 20 }],
      seatMapVersion: 0,
      createdAt: day(-20),
      updatedAt: new Date(),
      __v: 0,
    },
    { upsert: true },
  );
}
say(`flights: ${FLIGHTS.length} (EMPTY route: CAI -> FRA on ${dayKey(5)})`);

/* ------------------------------------------------------------------ */
/* Hotels and rooms                                                    */
/* ------------------------------------------------------------------ */

const range = (startOffset, endOffset) => ({ start: day(startOffset), end: day(endOffset) });

const room = (key, roomName, type, beds, maxOccupancy, pricePerNight, options = {}) => ({
  _id: oid(key), roomName, type, beds, maxOccupancy, pricePerNight,
  active: true,
  availableRanges: [range(1, 45)],
  blockedRanges: [],
  ...options,
});

const HOTELS = [
  {
    _id: oid('H1'), name: 'Evaluation Grand Nile', address: '15 Corniche El Nil, Cairo',
    city: 'cairo', country: 'EG',
    description: 'The main evaluation hotel: Nile views, full amenities and eight controlled rooms.',
    photos: [
      'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1400&q=80',
      'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?w=1400&q=80',
      'https://images.unsplash.com/photo-1740324351912-b9189685ab1a?fm=jpg&q=60&w=1400',
    ],
    amenities: ['WiFi', 'Pool', 'Spa', 'Breakfast Included', 'Airport Shuttle', 'Nile View'],
    stars: 5, checkInTime: '14:00', checkOutTime: '12:00',
    moderatorId: oid('M3'), active: true,
    cancellationTiers: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }, { daysBefore: 1, refundPercent: 20 }],
    acceptedPayments: ['card'], policyNotes: 'Free cancellation up to 7 days before check-in.',
    averageRating: 0, ratingCount: 0,
    rooms: [
      room('R1', '101', 'Double', 1, 2, 9000),
      room('R2', '102', 'Double', 1, 2, 13500),
      room('R3', '103', 'Double', 1, 2, 10800),
      room('R4', '104', 'Double', 1, 2, 9000),
      room('R5', '105', 'Double', 1, 2, 9900, { blockedRanges: [range(5, 8)] }),
      room('R6', '106', 'Double', 1, 2, 18000),
      room('R7', '107', 'Double', 1, 2, 18000),
      room('R8', '108', 'Double', 1, 2, 8100),
    ],
  },
  {
    _id: oid('H2'), name: 'Evaluation Cairo Unrated', address: '4 Tahrir Square, Cairo',
    city: 'cairo', country: 'EG',
    description: 'Unrated evaluation hotel with two free rooms for the D+5 to D+8 window.',
    photos: ['https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1400&q=80'],
    amenities: ['WiFi', 'Breakfast Included'], stars: 3, checkInTime: '14:00', checkOutTime: '12:00',
    moderatorId: oid('M4'), active: true,
    cancellationTiers: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }],
    acceptedPayments: ['card'], policyNotes: '',
    averageRating: 0, ratingCount: 0,
    rooms: [
      room('H2R1', '201', 'Twin', 2, 2, 4500, { availableRanges: [range(5, 8)] }),
      room('H2R2', '202', 'Twin', 2, 2, 4500, { availableRanges: [range(5, 8)] }),
    ],
  },
  {
    _id: oid('H4'), name: 'Evaluation Luxor Palace', address: 'Karnak Temple Road, Luxor',
    city: 'luxor', country: 'EG',
    description: 'Luxor stay used by the Nile itinerary, with rooms free for D+7 to D+9.',
    photos: ['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?fm=jpg&q=80&w=1400'],
    amenities: ['WiFi', 'Pool', 'Nile View'], stars: 4, checkInTime: '15:00', checkOutTime: '11:00',
    active: true,
    cancellationTiers: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 3, refundPercent: 50 }],
    acceptedPayments: ['card'], policyNotes: '',
    averageRating: 0, ratingCount: 0,
    rooms: [
      room('H4R1', '301', 'Double', 1, 2, 6500, { availableRanges: [range(7, 9)] }),
      room('H4R2', '302', 'Double', 1, 2, 7900, { availableRanges: [range(7, 9)] }),
    ],
  },
];

for (const hotel of HOTELS) {
  await c('hotels').replaceOne(
    { _id: hotel._id },
    { ...hotel, reservationVersion: 0, createdAt: day(-90), updatedAt: new Date(), __v: 0 },
    { upsert: true },
  );
}
say(`hotels: ${HOTELS.length} (H1 rooms R1-R8)`);

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */

const paymentRecords = [];

async function createPayment(key, { userId, bookingModel, bookingId, amount, status = 'Succeeded', refund = false, demoStatus = null }) {
  let stripePaymentId = `demo_pi_seed_${key.toLowerCase()}`;
  let finalStatus = demoStatus ?? status;
  let stripeRefundId;
  let refundStatus;

  if (stripe) {
    try {
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(amount * 100),
        currency: 'egp',
        payment_method: 'pm_card_visa',
        confirm: true,
        description: `Travel Platform evaluation ${key}`,
        metadata: { bookingId: String(bookingId), seed: key },
      });
      stripePaymentId = intent.id;
      finalStatus = intent.status === 'succeeded' ? 'Succeeded' : 'Pending';
      if (refund && intent.status === 'succeeded') {
        const result = await stripe.refunds.create({ payment_intent: intent.id });
        stripeRefundId = result.id;
        refundStatus = 'Refunded';
        finalStatus = 'Refunded';
      }
    } catch (error) {
      warnings.push(`Stripe ${key} failed: ${error.message}`);
      console.warn(`! Stripe payment ${key} failed: ${error.message}`);
    }
  } else if (refund) {
    finalStatus = 'Refunded';
    stripeRefundId = `demo_re_seed_${key.toLowerCase()}`;
    refundStatus = 'Refunded';
  }

  const doc = {
    _id: oid(`PAY-${key}`),
    userId,
    bookingModel,
    bookingId,
    stripePaymentId,
    // Payment.amount is stored in Stripe's smallest currency unit (piasters
    // for EGP), not the booking's display-unit amount.
    amount: Math.round(amount * 100),
    currency: 'egp',
    status: finalStatus,
    ...(stripeRefundId ? { stripeRefundId } : {}),
    ...(refundStatus ? { refundStatus } : {}),
    createdAt: day(-2),
    updatedAt: new Date(),
    __v: 0,
  };
  paymentRecords.push(doc);
  return doc;
}

/* ------------------------------------------------------------------ */
/* Flight bookings                                                     */
/* ------------------------------------------------------------------ */

const passenger = (key, index = 0) => ({
  fullName: `Passenger ${key}-${index + 1}`,
  dateOfBirth: new Date('1992-04-12T00:00:00.000Z'),
  passportNumber: `P${String(oid(`${key}-passport-${index}`)).slice(-8)}`,
  type: 'adult',
  extraBags: 0,
  extraBagWeightKg: 0,
});

const flightBooking = async (key, data) => {
  const doc = {
    _id: oid(key),
    reference: key,
    userId: data.userId,
    flightId: data.flightId,
    cabin: data.cabin,
    seats: data.seats,
    total: data.total,
    status: data.status,
    holdExpiresAt: data.holdExpiresAt ?? day(5, 23, 59),
    passengers: data.passengers ?? [passenger(key, 0)],
    seatNumbers: data.seatNumbers ?? [],
    policiesAccepted: true,
    policiesAcceptedAt: day(-2),
    segments: data.segments ?? [{ flightId: data.flightId, cabin: data.cabin, seats: data.seats, total: data.total, seatNumbers: data.seatNumbers ?? [] }],
    createdAt: data.createdAt ?? day(-2),
    updatedAt: new Date(),
    __v: 0,
  };
  if (data.returnFlightId) {
    doc.returnFlightId = data.returnFlightId;
    doc.returnCabin = data.returnCabin;
  }
  await c('flightbookings').replaceOne({ _id: doc._id }, doc, { upsert: true });
  return doc;
};

await flightBooking('FB1', {
  userId: oid('U1'), flightId: oid('F4'), cabin: 'Economy', seats: 1, total: 1000, status: 'Confirmed',
  seatNumbers: ['12A'],
});
await createPayment('FB1', { userId: oid('U1'), bookingModel: 'FlightBooking', bookingId: oid('FB1'), amount: 1000 });

await flightBooking('FB2', {
  userId: oid('U1'), flightId: oid('F4'), cabin: 'Economy', seats: 1, total: 1000, status: 'Cancelled',
  seatNumbers: ['12B'], createdAt: day(-30),
});
await createPayment('FB2', { userId: oid('U1'), bookingModel: 'FlightBooking', bookingId: oid('FB2'), amount: 1000, refund: true });

await flightBooking('FB3', {
  userId: oid('U2'), flightId: oid('F4'), cabin: 'Economy', seats: 1, total: 1000, status: 'Confirmed',
  seatNumbers: ['14C'],
});
await createPayment('FB3', { userId: oid('U2'), bookingModel: 'FlightBooking', bookingId: oid('FB3'), amount: 1000 });

await flightBooking('FB4', {
  userId: oid('U6'), flightId: oid('F9'), cabin: 'Economy', seats: 1, total: 5000, status: 'Confirmed',
  seatNumbers: ['9A'],
});
await createPayment('FB4', { userId: oid('U6'), bookingModel: 'FlightBooking', bookingId: oid('FB4'), amount: 5000 });

await flightBooking('FB5', {
  userId: oid('U2'), flightId: oid('F5'), cabin: 'Economy', seats: 1, total: 1000, status: 'Confirmed',
  seatNumbers: ['7B'],
});
await createPayment('FB5', { userId: oid('U2'), bookingModel: 'FlightBooking', bookingId: oid('FB5'), amount: 1000 });

await flightBooking('FB6', {
  userId: oid('U1'), flightId: oid('F6'), cabin: 'Economy', seats: 1, total: 1000, status: 'Completed',
  seatNumbers: ['3A'], createdAt: day(-40), holdExpiresAt: day(-40),
});
await createPayment('FB6', { userId: oid('U1'), bookingModel: 'FlightBooking', bookingId: oid('FB6'), amount: 1000 });

await flightBooking('FB7', {
  userId: oid('U2'), flightId: oid('F3'), cabin: 'Economy', seats: 1, total: 4800, status: 'Expired',
  holdExpiresAt: minutes(-25), createdAt: minutes(-35),
});
await createPayment('FB7', {
  userId: oid('U2'), bookingModel: 'FlightBooking', bookingId: oid('FB7'), amount: 4800,
  status: 'Failed', demoStatus: 'Failed',
});

say('flight bookings: FB1-FB7');

/* ------------------------------------------------------------------ */
/* Hotel bookings and reviews                                          */
/* ------------------------------------------------------------------ */

const hotelBooking = async (key, data) => {
  const doc = {
    _id: oid(key),
    reference: key,
    userId: data.userId,
    hotelId: data.hotelId,
    rooms: data.rooms,
    checkIn: data.checkIn,
    checkOut: data.checkOut,
    total: data.total,
    status: data.status,
    holdExpiresAt: data.holdExpiresAt ?? day(5, 23, 59),
    policiesAccepted: true,
    policiesAcceptedAt: day(-2),
    createdAt: data.createdAt ?? day(-2),
    updatedAt: new Date(),
    __v: 0,
  };
  await c('hotelbookings').replaceOne({ _id: doc._id }, doc, { upsert: true });
  return doc;
};

const reservedRoom = (roomKey, roomName, pricePerNight, adults = 2) => ({
  roomId: oid(roomKey), roomName, maxOccupancy: 2, adults, children: 0, pricePerNight,
});

await hotelBooking('HB1', {
  userId: oid('U1'), hotelId: oid('H1'), rooms: [reservedRoom('R7', '107', 2000)],
  checkIn: day(-10), checkOut: day(-7), total: 6000, status: 'Completed', holdExpiresAt: day(-12),
});
await createPayment('HB1', { userId: oid('U1'), bookingModel: 'HotelBooking', bookingId: oid('HB1'), amount: 6000 });

await hotelBooking('HB2', {
  userId: oid('U1'), hotelId: oid('H1'), rooms: [reservedRoom('R1', '101', 1000)],
  checkIn: day(20), checkOut: day(22), total: 2000, status: 'Confirmed',
});
await createPayment('HB2', { userId: oid('U1'), bookingModel: 'HotelBooking', bookingId: oid('HB2'), amount: 2000 });

await hotelBooking('HB3', {
  userId: oid('U2'), hotelId: oid('H2'), rooms: [reservedRoom('H2R1', '201', 800)],
  checkIn: day(6), checkOut: day(8), total: 1600, status: 'Expired', holdExpiresAt: minutes(-30),
  createdAt: minutes(-40),
});
await createPayment('HB3', { userId: oid('U2'), bookingModel: 'HotelBooking', bookingId: oid('HB3'), amount: 1600, status: 'Failed', demoStatus: 'Failed' });

await hotelBooking('HB4', {
  userId: oid('U2'), hotelId: oid('H1'), rooms: [reservedRoom('R8', '108', 900)],
  checkIn: day(5), checkOut: day(6), total: 900, status: 'Confirmed',
});
await createPayment('HB4', { userId: oid('U2'), bookingModel: 'HotelBooking', bookingId: oid('HB4'), amount: 900 });

await hotelBooking('HB5', {
  userId: oid('U2'), hotelId: oid('H1'), rooms: [reservedRoom('R4', '104', 1000)],
  checkIn: day(6), checkOut: day(7), total: 1000, status: 'Confirmed',
});
await createPayment('HB5', { userId: oid('U2'), bookingModel: 'HotelBooking', bookingId: oid('HB5'), amount: 1000 });

await hotelBooking('HB6', {
  userId: oid('U1'), hotelId: oid('H1'), rooms: [reservedRoom('R2', '102', 1500)],
  checkIn: day(15), checkOut: day(17), total: 3000, status: 'Cancelled', createdAt: day(-45),
});
await createPayment('HB6', { userId: oid('U1'), bookingModel: 'HotelBooking', bookingId: oid('HB6'), amount: 3000, refund: true });

// Eleven completed stays at H1 back the reviews required by RV1.
const reviewers = ['U5', 'U8', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17'];
const roomCycle = [
  ['R1', '101', 1000], ['R2', '102', 1500], ['R3', '103', 1200], ['R6', '106', 2000],
  ['R7', '107', 2000], ['R8', '108', 900], ['R1', '101', 1000],
];
const ratings = [5, 4, 5, 3, 4, 5, 4, 3, 5, 4, 5];
let ratingSum = 0;

for (let index = 0; index < reviewers.length; index += 1) {
  const key = reviewers[index];
  const stayKey = `RVS${index + 1}`;
  const [roomKey, roomName, price] = roomCycle[index % roomCycle.length];
  const start = -60 + index * 4;
  await hotelBooking(stayKey, {
    userId: oid(key), hotelId: oid('H1'), rooms: [reservedRoom(roomKey, roomName, price)],
    checkIn: day(start), checkOut: day(start + 2), total: price * 2, status: 'Completed',
    holdExpiresAt: day(start - 2), createdAt: day(start - 20),
  });
  await createPayment(stayKey, { userId: oid(key), bookingModel: 'HotelBooking', bookingId: oid(stayKey), amount: price * 2 });

  const review = {
    _id: oid(`RV-${index + 1}`),
    bookingId: oid(stayKey),
    hotelId: oid('H1'),
    userId: oid(key),
    rating: ratings[index],
    body: `Review ${index + 1}: ${ratings[index]}-star stay at the Evaluation Grand Nile.`,
    hidden: false,
    createdAt: day(start + 3),
    updatedAt: day(start + 3),
    __v: 0,
  };
  await c('reviews').replaceOne({ _id: review._id }, review, { upsert: true });
  ratingSum += ratings[index];
}

await c('hotels').updateOne(
  { _id: oid('H1') },
  { $set: { averageRating: Math.round((ratingSum / ratings.length) * 10) / 10, ratingCount: ratings.length } },
);
say(`hotel bookings: HB1-HB6 + ${reviewers.length} completed stays; reviews: ${reviewers.length}`);

/* ------------------------------------------------------------------ */
/* Payments insert                                                     */
/* ------------------------------------------------------------------ */

for (const payment of paymentRecords) {
  await c('payments').replaceOne({ _id: payment._id }, payment, { upsert: true });
}
say(`payments: ${paymentRecords.length}${stripe ? ' (real Stripe test intents)' : ' (demo ids - run with --stripe + keys for STR)'}`);

/* ------------------------------------------------------------------ */
/* Itineraries                                                         */
/* ------------------------------------------------------------------ */

const activity = (name, cost, currency = 'EGP', images = [], description = '') => ({
  name, description, cost, currency, images, time: '10:00',
});
const budget = (category, amount, currency = 'EGP') => ({ category, amount, currency });
const transport = (mode, fromCity, toCity, amount, currency = 'EGP') => ({ mode, fromCity, toCity, amount, currency });
const itineraryDay = (number, city, notes, activities = [], budgets = [], transports = []) => ({
  number, city, notes, activities, budget: budgets, transport: transports,
});

const I1days = [
  itineraryDay(1, 'cairo', 'Arrive and explore Islamic Cairo.', [activity('Khan el-Khalili walk', 150)]),
  itineraryDay(2, 'cairo', 'Pyramids and the Grand Egyptian Museum.', [activity('Giza pyramids tour', 700, 'EGP', ['https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?w=1200&q=80'])]),
  itineraryDay(3, 'luxor', 'Fly south and visit Karnak.', [activity('Karnak Temple', 400, 'EGP', ['https://images.unsplash.com/photo-1568322445389-f64ac2515020?w=1200&q=80'])]),
  itineraryDay(4, 'luxor', 'Valley of the Kings at sunrise.', [activity('Valley of the Kings', 600)]),
];

const I2days = [
  itineraryDay(1, 'cairo', 'Nile dinner cruise.', [activity('Nile dinner cruise', 900, 'EGP', ['https://images.unsplash.com/photo-1568322445389-f64ac2515020?w=1200&q=80'])], [budget('food', 700)], []),
  itineraryDay(2, 'cairo', 'Old Cairo and Coptic quarter.', [activity('Old Cairo walking tour', 300, 'EGP', ['https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?w=1200&q=80'])], [budget('food', 500)], [transport('train', 'cairo', 'luxor', 800)]),
  itineraryDay(3, 'luxor', 'Karnak and Luxor temples.', [activity('Karnak Temple', 400, 'EGP', ['https://images.unsplash.com/photo-1568322445389-f64ac2515020?w=1200&q=80'])], [budget('food', 450)], []),
  itineraryDay(4, 'luxor', 'West bank and hot-air balloon.', [activity('Hot-air balloon', 1800, 'EGP', ['https://images.unsplash.com/photo-1507501336603-6e31db2be093?w=1200&q=80'])], [budget('food', 400)], []),
  itineraryDay(5, 'luxor', 'Return to Cairo.', [activity('Luxor Museum', 250)], [budget('food', 350)], [transport('flight', 'luxor', 'cairo', 1000)]),
];

const I3days = Array.from({ length: 60 }, (_, index) => itineraryDay(
  index + 1,
  index % 3 === 0 ? 'cairo' : index % 3 === 1 ? 'luxor' : 'dubai',
  `Day ${index + 1} of the grand 60-day tour.`,
  [activity(`Day ${index + 1} sightseeing`, 100 + index * 5)],
));

const I4days = [
  itineraryDay(1, 'cairo', 'Budget day.', [activity('Museum entry', 700)], [
    budget('food', 500), budget('accommodation', 2000), budget('local transport', 300),
  ], [transport('train', 'cairo', 'luxor', 1000)]),
];

const I5days = [
  itineraryDay(1, 'cairo', 'Mixed currency day.', [activity('Desert jeep tour', 50, 'USD')], [budget('food', 1000, 'EGP')]),
];

const ITINERARIES = [
  { _id: oid('I1'), ownerId: oid('U1'), title: 'Egypt in Four Days', countries: ['EG'], startDate: day(5), visibility: 'Private', days: I1days },
  { _id: oid('I2'), ownerId: oid('U1'), title: 'Nile Discovery', countries: ['EG'], startDate: day(6), visibility: 'Public', days: I2days },
  { _id: oid('I3'), ownerId: oid('U1'), title: 'Grand 60-Day Egypt and Beyond', countries: ['EG', 'AE'], startDate: day(10), visibility: 'Public', days: I3days },
  { _id: oid('I3c'), ownerId: oid('U2'), title: 'Grand 60-Day Egypt and Beyond (clone)', countries: ['EG', 'AE'], startDate: day(10), visibility: 'Private', days: I3days, clonedFromAuthor: oid('U1') },
  { _id: oid('I4'), ownerId: oid('U1'), title: 'Exact EGP Budget Trip', countries: ['EG'], startDate: day(12), visibility: 'Private', days: I4days },
  { _id: oid('I5'), ownerId: oid('U1'), title: 'Mixed Currency Trip', countries: ['EG'], startDate: day(13), visibility: 'Private', days: I5days },
  { _id: oid('I6'), ownerId: oid('U5'), title: 'Disposable Public Journey', countries: ['EG'], startDate: day(14), visibility: 'Public', days: I1days },
  { _id: oid('I7'), ownerId: oid('U2'), title: 'Reported Public Journey', countries: ['EG'], startDate: day(15), visibility: 'Public', days: I1days },
];

for (const itinerary of ITINERARIES) {
  await c('itineraries').replaceOne(
    { _id: itinerary._id },
    { ...itinerary, linkedBookings: [], hidden: false, createdAt: day(-8), updatedAt: new Date(), __v: 0 },
    { upsert: true },
  );
}
say(`itineraries: ${ITINERARIES.length} (I3 has 60 days, I4 totals 4500 EGP)`);

/* ------------------------------------------------------------------ */
/* Blog posts, comments, likes                                         */
/* ------------------------------------------------------------------ */

const commentDoc = (key, userId, body, createdAt = day(-3)) => ({
  _id: oid(key), userId, body, hidden: false, createdAt,
});

const POST_USERS = ['U1', 'U2', 'U8', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19'];

const makeLuxorPost = (number) => {
  const author = POST_USERS[number - 4] ?? 'U8';
  const score = number <= 12 ? number - 3 : 10;
  const likeCount = Math.min(score, 6);
  const commentCount = Math.max(0, score - likeCount);
  const likes = Array.from({ length: likeCount }, (_, index) => oid(POST_USERS[(index + 1) % POST_USERS.length]));
  const comments = Array.from({ length: commentCount }, (_, index) => commentDoc(
    `P${number}-C${index + 1}`, oid(POST_USERS[(index + 2) % POST_USERS.length]),
    `Luxor tip ${number}.${index + 1}`, day(-20 + number),
  ));
  return {
    _id: oid(`P${number}`), authorId: oid(author),
    title: `Luxor travel notes ${number}`,
    body: `A published story about Luxor, temples and the Nile. Entry ${number}.`,
    tags: ['luxor', 'egypt'],
    images: ['https://images.unsplash.com/photo-1568322445389-f64ac2515020?w=1200&q=80'],
    itineraries: [], status: 'Published', likes, comments, hidden: false,
    createdAt: day(-30 + number), updatedAt: day(-30 + number), __v: 0,
  };
};

const POSTS = [
  {
    _id: oid('P1'), authorId: oid('U1'), title: 'Draft: My Nile Packing List', body: 'Draft body with two tags and one image.',
    tags: ['egypt', 'nile'], images: ['https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?w=1200&q=80'],
    itineraries: [oid('I2')], status: 'Draft', likes: [], comments: [], hidden: false,
    createdAt: day(-5), updatedAt: day(-5),
  },
  {
    _id: oid('P2'), authorId: oid('U1'), title: 'Sailing the Nile at sunset', body: 'A published Nile story with two images, a comment and a like.',
    tags: ['egypt', 'nile'],
    images: ['https://images.unsplash.com/photo-1568322445389-f64ac2515020?w=1200&q=80', 'https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?w=1200&q=80'],
    itineraries: [oid('I2')], status: 'Published', likes: [oid('U2')],
    comments: [
      commentDoc('C1', oid('U2'), 'Beautiful sunset cruise!', day(-6)),
      commentDoc('C2', oid('U3'), 'Reported comment on P2.', day(-5)),
      commentDoc('C3', oid('U4'), 'A comment that has not been reported.', day(-4)),
    ],
    hidden: false, createdAt: day(-9), updatedAt: day(-4),
  },
  {
    _id: oid('P3'), authorId: oid('U2'), title: 'Cairo street food guide', body: 'Published post by U2 covering koshari and taameya.',
    tags: ['egypt', 'food'], images: [], itineraries: [], status: 'Published', likes: [oid('U1')],
    comments: [commentDoc('P3-C1', oid('U1'), 'Great list!', day(-8))], hidden: false,
    createdAt: day(-12), updatedAt: day(-8),
  },
  ...Array.from({ length: 11 }, (_, index) => makeLuxorPost(index + 4)),
  {
    _id: oid('P15'), authorId: oid('U5'), title: 'Disposable traveler story', body: 'Published post owned by U5; hidden when the account is deactivated.',
    tags: ['egypt'], images: [], itineraries: [oid('I6')], status: 'Published', likes: [], comments: [], hidden: false,
    createdAt: day(-7), updatedAt: day(-7),
  },
];

for (const post of POSTS) {
  await c('posts').replaceOne({ _id: post._id }, { ...post, createdAt: post.createdAt ?? day(-7), updatedAt: new Date(), __v: 0 }, { upsert: true });
}
say(`posts: ${POSTS.length} (P4-P14 Luxor search set, P13/P14 tied score)`);

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

const firstReview = await c('reviews').findOne({ hotelId: oid('H1') });
const REPORTS = [
  { _id: oid('REP1'), reporterId: oid('U2'), contentType: 'post', contentId: oid('P5'), reason: 'Spam content in the post.' },
  { _id: oid('REP2'), reporterId: oid('U3'), contentType: 'comment', contentId: oid('C2'), reason: 'Offensive comment.' },
  { _id: oid('REP3'), reporterId: oid('U4'), contentType: 'review', contentId: firstReview?._id, reason: 'Review looks fabricated.' },
  { _id: oid('REP4'), reporterId: oid('U1'), contentType: 'itinerary', contentId: oid('I7'), reason: 'Copied itinerary content.' },
];
for (const report of REPORTS) {
  await c('reports').replaceOne(
    { _id: report._id },
    { ...report, status: 'open', createdAt: day(-2), updatedAt: new Date(), __v: 0 },
    { upsert: true },
  );
}
say(`reports: ${REPORTS.length} open`);

/* ------------------------------------------------------------------ */
/* Notifications, audit log, FX cache                                  */
/* ------------------------------------------------------------------ */

const NOTIFICATIONS = [
  {
    _id: oid('NOT1'), userId: oid('U1'), type: 'flight_booking_confirmed',
    message: 'Booking FB1 to Dubai is confirmed.', read: false, data: { reference: 'FB1' }, createdAt: day(-1),
  },
  {
    _id: oid('NOT2'), userId: oid('U1'), type: 'refund_processed',
    message: 'Refund for cancelled booking FB2 was processed.', read: false, data: { reference: 'FB2' }, createdAt: day(-2),
  },
  {
    _id: oid('NOT3'), userId: oid('U1'), type: 'flight_schedule_change',
    message: 'Flight MS104 departure time changed; please review your booking.', read: false, data: { flight: 'MS104' }, createdAt: day(-1, 6),
  },
];
for (const notification of NOTIFICATIONS) {
  await c('notifications').replaceOne({ _id: notification._id }, { ...notification, updatedAt: new Date(), __v: 0 }, { upsert: true });
}

const AUDIT = [
  { _id: oid('LOG1'), adminId: oid('A1'), action: 'user.suspended', entityType: 'user', entityId: oid('U3'), details: { reason: 'Policy violation' }, createdAt: day(-6) },
  { _id: oid('LOG2'), adminId: oid('A1'), action: 'provider.deactivated', entityType: 'airline', entityId: oid('AL4'), details: { reason: 'Compliance review' }, createdAt: day(-4) },
  { _id: oid('LOG3'), adminId: oid('A1'), action: 'report.dismissed', entityType: 'report', entityId: oid('REP1'), details: { note: 'No action needed' }, createdAt: day(-3) },
];
for (const log of AUDIT) {
  await c('auditlogs').replaceOne({ _id: log._id }, { ...log, updatedAt: new Date(), __v: 0 }, { upsert: true });
}

const today = new Date().toISOString().slice(0, 10);
await c('fxratecaches').replaceOne(
  { base: 'USD' },
  {
    base: 'USD',
    rates: { USD: 1, EGP: 50, EUR: 0.92, GBP: 0.79, AED: 3.67, SAR: 3.75, JPY: 155, TRY: 34, CAD: 1.37 },
    date: today,
    timestamp: Math.floor(Date.now() / 1000),
    fetchedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    __v: 0,
  },
  { upsert: true },
);
await c('fxratecaches').replaceOne(
  { base: 'EGP' },
  {
    base: 'EGP',
    rates: { EGP: 1, USD: 0.02, EUR: 0.018, GBP: 0.016 },
    date: today,
    timestamp: Math.floor(Date.now() / 1000),
    fetchedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    __v: 0,
  },
  { upsert: true },
);

say(`notifications: ${NOTIFICATIONS.length}, audit logs: ${AUDIT.length}, FX cache: USD + EGP (${today})`);

/* ------------------------------------------------------------------ */
/* Summary                                                             */
/* ------------------------------------------------------------------ */

say('');
say('Evaluation seed complete.');
say(`  date D = ${DATE}`);
say(`  users: ${userDocs.length} (password ${PASSWORD}; admin ${ADMIN_PASSWORD})`);
say(`  flights F1-F11; EMPTY route CAI -> FRA on ${dayKey(5)}`);
say(`  hotels H1, H2, H4; rooms R1-R8`);
say(`  bookings FB1-FB7, HB1-HB6 + completed review stays`);
say(`  itineraries I1-I7, I3c; posts P1-P15`);
say(`  FX cache and U1 unread notifications ready`);
if (warnings.length) {
  say('');
  say('Warnings:');
  for (const warning of warnings) say(`  - ${warning}`);
  say('Fix these before the evaluation (STR requires real Stripe test payments).');
}

await connection.close();
