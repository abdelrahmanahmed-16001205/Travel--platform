/** Shared itinerary types and small formatting helpers. */

import { PLATFORM_CURRENCY } from './constants';

export const BUDGET_CATEGORIES = ['Food', 'Accommodation', 'In-city transport', 'Activities'] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const TRANSPORT_MODES = ['Flight', 'Train', 'Bus', 'Car', 'Ferry', 'Other'] as const;

export type ItineraryActivity = {
  _id?: string;
  name: string;
  description?: string;
  time?: string;
  cost?: number;
  currency?: string;
  images: string[];
};

export type ItineraryBudgetEntry = {
  _id?: string;
  category: string;
  amount: number;
  currency: string;
};

export type ItineraryTransportEntry = {
  _id?: string;
  mode: string;
  fromCity: string;
  toCity: string;
  amount: number;
  currency: string;
};

export type ItineraryDay = {
  _id?: string;
  number: number;
  city: string;
  notes?: string;
  date?: string;
  activities: ItineraryActivity[];
  budget: ItineraryBudgetEntry[];
  transport: ItineraryTransportEntry[];
};

export type ItineraryOwner = { _id?: string; name?: string } | string | null;

export type ItineraryBookingLink = {
  bookingId: string;
  type: 'flight' | 'hotel';
  reference: string;
  summary?: string;
  attachedAt?: string;
  booking?: unknown;
};

export type ItineraryCityGroup = {
  city: string;
  firstDay: number;
  lastDay: number;
  days: number;
  budgetByCurrency: Record<string, number>;
};

export type Itinerary = {
  _id: string;
  title: string;
  countries: string[];
  startDate: string;
  visibility: 'Private' | 'Public';
  days: ItineraryDay[];
  linkedBookings?: ItineraryBookingLink[];
  ownerId?: ItineraryOwner;
  clonedFromAuthor?: string;
  createdAt?: string;
  updatedAt?: string;
  budgetSummary?: Record<string, Record<string, number>>;
  cityGroups?: ItineraryCityGroup[];
};

export type ConvertedBudgetEntry = {
  category: string;
  day: number;
  original: { amount: number; currency: string };
  converted: { amount: number; currency: string };
  rate: number;
};

export type ConvertedBudget = {
  currency: string;
  rateDate?: string | null;
  total: number;
  categories: Record<string, number>;
  byDay: Record<string, number>;
  entries: ConvertedBudgetEntry[];
};

export type ItineraryBudgetResponse = ConvertedBudget & {
  itineraryId: string;
  requestedCurrency: string;
  byCurrency: Record<string, Record<string, number>>;
};

export type HotelSuggestion = {
  _id: string;
  name: string;
  city?: string;
  country?: string;
  address?: string;
  stars?: number;
  averageRating?: number;
  ratingCount?: number;
  photos?: string[];
};

export type FlightSuggestion = {
  _id: string;
  flightNumber?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  departureAt?: string;
  arrivalAt?: string;
  status?: string;
  airlineId?: { name?: string; code?: string } | string;
};

export type ItineraryHotelsResponse = {
  itineraryId: string;
  destinations: { code: string; name: string; city: string; country: string }[];
  linked: ItineraryBookingLink[];
  suggestions: HotelSuggestion[];
};

export type ItineraryFlightsResponse = {
  itineraryId: string;
  destinationAirports: string[];
  linked: ItineraryBookingLink[];
  suggestions: FlightSuggestion[];
};

export type HotelBookingOption = {
  _id: string;
  reference?: string;
  status?: string;
  checkIn?: string;
  checkOut?: string;
  total?: number;
  hotelId?: { _id?: string; name?: string; city?: string; country?: string } | string;
};

export type FlightBookingOption = {
  _id: string;
  reference?: string;
  status?: string;
  flightId?:
    | {
        flightNumber?: string;
        departureAirport?: string;
        arrivalAirport?: string;
        departureAt?: string;
      }
    | string;
};

export function countryName(code: string): string {
  if (!code) return '';
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase());
    return display ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function cityName(cityId: string): string {
  if (!cityId) return '';
  return cityId
    .replace(/[_-]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function toDateInput(value?: string): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function formatMoney(amount: number, currency: string = PLATFORM_CURRENCY): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function ownerName(owner: ItineraryOwner): string {
  if (!owner) return 'Traveller';
  if (typeof owner === 'string') return 'Traveller';
  return owner.name?.trim() || 'Traveller';
}
