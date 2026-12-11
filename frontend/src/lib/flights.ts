/** Shared flight and flight-booking shapes used by the booking flow. */

import { destinationByCode } from './destinations';

export const CABIN_CATEGORIES = ['Economy', 'Premium Economy', 'Business', 'First'] as const;

export type Cabin = {
  _id?: string;
  category: string;
  seats: number;
  bookedSeats: number;
  heldSeats: number;
  seatsRemaining?: number;
  price: number;
  freeBags: number;
  bagWeightKg: number;
};

export type AirlineRef = { name?: string; code?: string; logoUrl?: string };

export type Flight = {
  _id: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalTime?: string;
  arrivalLocalTime?: string;
  status?: string;
  season?: string;
  airlineId?: AirlineRef | string;
  cabins: Cabin[];
  extraBagPrice?: number;
  maxExtraBags?: number;
  cancellationTiers?: { daysBefore: number; refundPercent: number }[];
};

export type PassengerType = 'adult' | 'child' | 'infant';

export type Passenger = {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  type?: PassengerType;
  extraBags?: number;
  extraBagWeightKg?: number;
};

export type FlightBooking = {
  _id: string;
  reference: string;
  cabin: string;
  seats: number;
  total: number;
  status: string;
  holdExpiresAt?: string;
  passengers?: Passenger[];
  seatNumbers?: string[];
  policiesAccepted?: boolean;
  paymentStatus?: string;
  paymentId?: string;
  refundStatus?: string;
  createdAt?: string;
  flightId?: Flight | string | null;
  returnFlightId?: Flight | string | null;
  returnCabin?: string;
  segments?: {
    flightId: string;
    cabin: string;
    seats: number;
    total: number;
    seatNumbers: string[];
  }[];
};

export type SeatMapData = {
  bookingId: string;
  flightId: string;
  cabin: string;
  seatCount: number;
  selected: string[];
  available: string[];
  taken: string[];
};

export type CabinSeatSection = {
  category: string;
  price: number;
  seats: number;
  seatsRemaining: number;
  freeBags: number;
  bagWeightKg: number;
  allSeats: string[];
  taken: string[];
  available: string[];
};

export type FlightSeatMapPreview = {
  flightId: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  cabins: CabinSeatSection[];
};

export type ETicket = {
  ticketNumber: string;
  reference: string;
  status: string;
  issuedAt: string;
  passengerCount: number;
  passengers: Passenger[];
  seats: string[];
  flight: {
    id: string;
    flightNumber: string;
    departureAirport: string;
    arrivalAirport: string;
    departureAt: string;
    arrivalAt: string;
  } | null;
  returnFlight?: {
    id: string;
    flightNumber: string;
    departureAirport: string;
    arrivalAirport: string;
    departureAt: string;
    arrivalAt: string;
  } | null;
  returnCabin?: string;
  returnSeats?: string[];
  cabin: string;
  total: number;
  paymentStatus?: string;
};

export function cabinRemaining(cabin: Cabin): number {
  return cabin.seatsRemaining ?? cabin.seats - cabin.bookedSeats - cabin.heldSeats;
}

export function airlineOf(flight?: Flight | null): AirlineRef {
  const ref = flight?.airlineId;
  return typeof ref === 'object' && ref ? ref : { name: 'Airline' };
}

export function flightOf(booking?: FlightBooking | null): Flight | null {
  if (!booking?.flightId) return null;
  return typeof booking.flightId === 'string' ? null : booking.flightId;
}

export function airportTimeZone(
  code?: string,
  airports?: ReadonlyArray<{ code?: string; timeZone?: string }>,
): string | undefined {
  if (!code) return undefined;
  const upper = code.toUpperCase();
  return airports?.find((a) => a.code?.toUpperCase() === upper)?.timeZone ?? destinationByCode(upper)?.timeZone;
}

export function formatDateTime(value?: string, timeZone?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone, timeZoneName: 'short' } : {}),
    });
  } catch {
    return date.toLocaleString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
}

export function formatTime(value?: string, timeZone?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    });
  } catch {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
}

export function formatDuration(from?: string, to?: string): string {
  if (!from || !to) return '—';
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  if (!Number.isFinite(minutes)) return '—';
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** Mirrors the backend rule: under 2 is an infant, under 12 a child. */
export function passengerType(dateOfBirth?: string, departureAt?: string): PassengerType {
  if (!dateOfBirth) return 'adult';
  const birth = new Date(dateOfBirth);
  const travel = departureAt ? new Date(departureAt) : new Date();
  if (Number.isNaN(birth.getTime()) || Number.isNaN(travel.getTime())) return 'adult';
  let years = travel.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday = travel.getUTCMonth() < birth.getUTCMonth()
    || (travel.getUTCMonth() === birth.getUTCMonth() && travel.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) years -= 1;
  if (years < 2) return 'infant';
  if (years < 12) return 'child';
  return 'adult';
}

export function statusBadgeClass(status?: string): string {
  const value = (status ?? '').toLowerCase();
  if (['confirmed', 'completed', 'succeeded', 'paid'].includes(value)) return 'bg-emerald-100 text-emerald-700';
  if (['cancelled', 'expired', 'failed'].includes(value)) return 'bg-red-100 text-red-700';
  if (['pending payment', 'pending', 'processing'].includes(value)) return 'bg-amber-100 text-amber-700';
  return 'bg-slate-100 text-slate-600';
}
