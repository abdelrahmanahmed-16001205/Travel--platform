/** Shared types, labels and helpers for the admin dashboard. */

import { PLATFORM_CURRENCY } from './constants';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export type AdminRole = 'user' | 'admin' | 'airline_moderator' | 'hotel_moderator';
export type AccountStatus = 'active' | 'suspended' | 'deactivated';

export type AdminAccount = {
  _id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: AccountStatus;
  createdAt?: string;
};

export type Paged<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};

export type PopulatedUser =
  | { _id?: string; name?: string; email?: string }
  | string
  | null
  | undefined;

export type PopulatedFlight =
  | {
      _id?: string;
      flightNumber?: string;
      departureAirport?: string;
      arrivalAirport?: string;
      departureAt?: string;
    }
  | string
  | null
  | undefined;

export type PopulatedHotel =
  | { _id?: string; name?: string; city?: string; country?: string }
  | string
  | null
  | undefined;

export type AdminFlightBooking = {
  _id: string;
  reference: string;
  type: 'flight';
  userId?: PopulatedUser;
  flightId?: PopulatedFlight;
  cabin?: string;
  seats?: number;
  total?: number;
  status?: string;
  createdAt?: string;
};

export type AdminHotelBooking = {
  _id: string;
  reference: string;
  type: 'hotel';
  userId?: PopulatedUser;
  hotelId?: PopulatedHotel;
  checkIn?: string;
  checkOut?: string;
  total?: number;
  status?: string;
  createdAt?: string;
};

export type AdminBooking = AdminFlightBooking | AdminHotelBooking;

export type AdminBookingPage = Paged<AdminBooking> & {
  breakdown?: { flights?: number; hotels?: number };
};

export type AuditLog = {
  _id: string;
  adminId?: PopulatedUser;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown> | null;
  createdAt?: string;
};

export type ProviderOption = {
  _id: string;
  name?: string;
  city?: string;
  country?: string;
  active?: boolean;
  moderatorId?: string | null;
};

export type AirlineOption = {
  _id: string;
  name?: string;
  code?: string;
  active?: boolean;
};

export type AnalyticsCountMap = Record<string, number>;

export type Analytics = {
  generatedAt: string;
  windowDays: number;
  users: {
    total: number;
    byRole: AnalyticsCountMap;
    byStatus: AnalyticsCountMap;
    newInWindow: number;
  };
  flights: {
    bookingsByStatus: AnalyticsCountMap;
    revenue: number;
    revenueInWindow: number;
  };
  hotels: {
    bookingsByStatus: AnalyticsCountMap;
    revenue: number;
    revenueInWindow: number;
  };
  revenue: {
    total: number;
    inWindow: number;
    byType: { flights: number; hotels: number };
  };
  reviews: { total: number; averageRating: number; hidden: number };
  posts: {
    byStatus: AnalyticsCountMap;
    likes: number;
    comments: number;
  };
  itineraries: { total: number; public: number };
  favourites: { total: number; byType: AnalyticsCountMap };
  topHotels: {
    hotelId?: string;
    name?: string;
    city?: string;
    bookings: number;
    revenue: number;
  }[];
  topAirlines: {
    airlineId?: string;
    name?: string;
    code?: string;
    bookings: number;
    revenue: number;
  }[];
  trend: {
    date: string;
    flightBookings: number;
    hotelBookings: number;
    revenue: number;
  }[];
};

export const ROLE_OPTIONS: { value: AdminRole; label: string }[] = [
  { value: 'user', label: 'Traveler' },
  { value: 'admin', label: 'Administrator' },
  { value: 'airline_moderator', label: 'Airline moderator' },
  { value: 'hotel_moderator', label: 'Hotel moderator' },
];

export const ACCOUNT_STATUS_OPTIONS: { value: AccountStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
];

export const BOOKING_STATUSES = [
  'Pending Payment',
  'Confirmed',
  'Completed',
  'Expired',
  'Cancelled',
] as const;

export const AUDIT_ACTIONS = [
  'create_moderator',
  'reset_password',
  'suspend_account',
  'reactivate_account',
  'deactivate_airline',
  'reactivate_airline',
  'deactivate_hotel',
  'reactivate_hotel',
  'content_delete',
] as const;

const ROLE_LABELS: Record<AdminRole, string> = {
  user: 'Traveler',
  admin: 'Administrator',
  airline_moderator: 'Airline moderator',
  hotel_moderator: 'Hotel moderator',
};

const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Active',
  suspended: 'Suspended',
  deactivated: 'Deactivated',
};

export const TEMPORARY_PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const MONGO_ID_PATTERN = /^[a-f\d]{24}$/i;

export function isMongoId(value: string): boolean {
  return MONGO_ID_PATTERN.test(value.trim());
}

export function titleCase(value: string): string {
  if (!value) return '';
  return value
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function roleLabel(role?: string): string {
  if (!role) return '—';
  return ROLE_LABELS[role as AdminRole] ?? titleCase(role);
}

export function accountStatusLabel(status?: string): string {
  if (!status) return '—';
  return ACCOUNT_STATUS_LABELS[status as AccountStatus] ?? titleCase(status);
}

export function statusTone(status?: string): Tone {
  switch (status) {
    case 'active':
    case 'Confirmed':
    case 'Completed':
      return 'success';
    case 'suspended':
    case 'Pending Payment':
      return 'warning';
    case 'deactivated':
    case 'Cancelled':
    case 'Expired':
      return 'error';
    default:
      return 'neutral';
  }
}

export function actionTone(action: string): Tone {
  if (/(deactivate|suspend|delete)/i.test(action)) return 'error';
  if (/(reactivate|approve|resolve)/i.test(action)) return 'success';
  if (/(create|add|register)/i.test(action)) return 'info';
  if (/(reset|update|edit|change)/i.test(action)) return 'warning';
  return 'neutral';
}

export function roleTone(role?: string): Tone {
  if (role === 'admin') return 'error';
  if (role === 'airline_moderator' || role === 'hotel_moderator') return 'info';
  return 'neutral';
}

function parseDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '—';
  return date.toLocaleString('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDate(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

export function formatDate(value?: string | null): string {
  const date = parseDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return '—';
  if (start && !end) return formatDate(start);
  if (!start && end) return formatDate(end);
  return `${formatDate(start)} – ${formatDate(end)}`;
}

export function formatCurrency(value?: number | null): string {
  const amount = Number(value);
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${PLATFORM_CURRENCY} ${safe.toLocaleString('en', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value?: number | null): string {
  const amount = Number(value);
  return (Number.isFinite(amount) ? amount : 0).toLocaleString('en');
}

export function displayPerson(person?: PopulatedUser): { name: string; email: string } {
  if (!person) return { name: 'Unknown', email: '' };
  if (typeof person === 'string') return { name: person, email: '' };
  const email = person.email?.trim() ?? '';
  const name = person.name?.trim() || email || 'Unknown';
  return { name, email: person.name ? email : '' };
}

export function initials(value?: string | null): string {
  return (value || '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function sumValues(map?: Record<string, number> | null): number {
  if (!map) return 0;
  return Object.values(map).reduce((total, value) => total + (Number(value) || 0), 0);
}

export function orderedEntries(
  map: Record<string, number> | undefined,
  order: readonly string[],
): { label: string; value: number }[] {
  const source = map ?? {};
  const known = order
    .map((label) => ({ label, value: source[label] ?? 0 }))
    .filter((entry) => entry.value > 0);
  const extra = Object.entries(source)
    .filter(([key]) => !order.includes(key))
    .map(([key, value]) => ({ label: titleCase(key), value: value ?? 0 }))
    .filter((entry) => entry.value > 0);
  return [...known, ...extra];
}

export function topEntries(
  map: Record<string, number> | undefined,
  limit = 5,
): { label: string; value: number }[] {
  return Object.entries(map ?? {})
    .map(([label, value]) => ({ label, value: value ?? 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function analyticsBookingTotal(data?: Analytics | null): number {
  if (!data) return 0;
  return sumValues(data.flights.bookingsByStatus) + sumValues(data.hotels.bookingsByStatus);
}

/* Shared Tailwind class strings keep the admin screens visually consistent. */

export const adminCard = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';
export const adminPanel = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
export const adminInput =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';
export const adminSelect = `${adminInput} pr-8`;
export const adminLabel = 'text-sm font-medium text-slate-700';
export const adminHint = 'text-xs text-slate-500';
export const adminPrimaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';
export const adminSecondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';
export const adminDangerButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';
export const adminDangerOutlineButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50';
export const adminSmallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
export const adminSmallDangerButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50';
export const adminTableHead =
  'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
export const adminTableCell = 'px-4 py-4 align-middle text-sm text-slate-700';
export const adminTableRow = 'border-b border-slate-100 last:border-0';
