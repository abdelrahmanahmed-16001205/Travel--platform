/**
 * Seasonal demand pricing for demo flights.
 *
 * Fares are deterministic for a route + date so a flight keeps the same price
 * after it has been generated, but the multiplier follows the travel calendar:
 * global peaks (New Year, Christmas, summer) plus regional holidays that matter
 * on one side of the route (Eid, Lunar New Year, Thanksgiving, Diwali, ...).
 */

export type HolidayPrice = { multiplier: number; label?: string };

type Window = {
  label: string;
  multiplier: number;
  /** ISO date (YYYY-MM-DD) for one-off holidays. */
  from: string;
  to: string;
  /** ISO alpha-2 country codes the holiday applies to; omitted means global. */
  countries?: string[];
};

type RecurringWindow = {
  label: string;
  multiplier: number;
  /** Month-day (MM-DD), matched every year. */
  from: string;
  to: string;
  countries?: string[];
};

const GLOBAL_RECURRING: RecurringWindow[] = [
  { label: 'New Year peak', multiplier: 1.45, from: '12-28', to: '01-05' },
  { label: 'Christmas peak', multiplier: 1.38, from: '12-20', to: '12-27' },
  { label: 'Summer peak', multiplier: 1.18, from: '06-20', to: '08-25' },
];

const REGIONAL_RECURRING: RecurringWindow[] = [
  { label: 'Independence Day', multiplier: 1.2, from: '07-01', to: '07-06', countries: ['US'] },
  { label: 'Golden Week', multiplier: 1.2, from: '04-27', to: '05-06', countries: ['JP'] },
  { label: 'Obon', multiplier: 1.22, from: '08-11', to: '08-16', countries: ['JP'] },
];

const EAST_ASIA = ['CN', 'HK', 'TW', 'SG', 'MY', 'VN', 'KR'];
const MUSLIM_MAJORITY = [
  'AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'EG', 'JO', 'MA', 'DZ', 'TN', 'LY', 'SD',
  'PK', 'BD', 'ID', 'MY', 'TR',
];

const DATED: Window[] = [
  // Lunar New Year
  { label: 'Lunar New Year', multiplier: 1.35, from: '2025-01-27', to: '2025-02-04', countries: EAST_ASIA },
  { label: 'Lunar New Year', multiplier: 1.35, from: '2026-02-15', to: '2026-02-23', countries: EAST_ASIA },
  { label: 'Lunar New Year', multiplier: 1.35, from: '2027-02-05', to: '2027-02-13', countries: EAST_ASIA },
  { label: 'Lunar New Year', multiplier: 1.35, from: '2028-01-25', to: '2028-02-02', countries: EAST_ASIA },
  // Eid al-Fitr
  { label: 'Eid al-Fitr', multiplier: 1.3, from: '2025-03-28', to: '2025-04-02', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Fitr', multiplier: 1.3, from: '2026-03-18', to: '2026-03-23', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Fitr', multiplier: 1.3, from: '2027-03-08', to: '2027-03-13', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Fitr', multiplier: 1.3, from: '2028-02-25', to: '2028-03-01', countries: MUSLIM_MAJORITY },
  // Eid al-Adha
  { label: 'Eid al-Adha', multiplier: 1.3, from: '2025-06-05', to: '2025-06-09', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Adha', multiplier: 1.3, from: '2026-05-25', to: '2026-05-29', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Adha', multiplier: 1.3, from: '2027-05-15', to: '2027-05-19', countries: MUSLIM_MAJORITY },
  { label: 'Eid al-Adha', multiplier: 1.3, from: '2028-05-04', to: '2028-05-08', countries: MUSLIM_MAJORITY },
  // Diwali
  { label: 'Diwali', multiplier: 1.25, from: '2025-10-18', to: '2025-10-24', countries: ['IN', 'NP'] },
  { label: 'Diwali', multiplier: 1.25, from: '2026-11-05', to: '2026-11-11', countries: ['IN', 'NP'] },
  { label: 'Diwali', multiplier: 1.25, from: '2027-10-26', to: '2027-11-01', countries: ['IN', 'NP'] },
  { label: 'Diwali', multiplier: 1.25, from: '2028-11-12', to: '2028-11-18', countries: ['IN', 'NP'] },
];

function monthDay(value: string): number {
  return Number(value.replace('-', ''));
}

function inRecurring(dayKey: number, window: RecurringWindow): boolean {
  const from = monthDay(window.from);
  const to = monthDay(window.to);
  // A New-Year style window wraps around 31 December into January.
  return from <= to ? dayKey >= from && dayKey <= to : dayKey >= from || dayKey <= to;
}

function matchesCountries(window: { countries?: string[] }, countries: string[]): boolean {
  if (!window.countries || window.countries.length === 0) return true;
  if (countries.length === 0) return false;
  const wanted = new Set(window.countries);
  return countries.some((code) => wanted.has(code));
}

/** The fourth Thursday of November, in UTC, as YYYY-MM-DD. */
function thanksgivingThursday(year: number): string {
  const first = new Date(Date.UTC(year, 10, 1));
  const firstWeekday = first.getUTCDay(); // 0 = Sunday
  const firstThursday = 1 + ((4 - firstWeekday + 7) % 7);
  const thursday = firstThursday + 21;
  return `${year}-11-${String(thursday).padStart(2, '0')}`;
}

function shiftDate(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function thanksgivingWindow(year: number): Window {
  const thursday = thanksgivingThursday(year);
  return {
    label: 'Thanksgiving',
    multiplier: 1.22,
    from: shiftDate(thursday, -1),
    to: shiftDate(thursday, 3),
    countries: ['US'],
  };
}

/**
 * Best applicable holiday multiplier for a travel date and the route's
 * countries. Windows do not stack: the strongest applicable demand wins.
 */
export function holidayPricing(date: string, countryCodes: string[] = []): HolidayPrice {
  const dayKey = monthDay(date.slice(5, 10));
  const countries = countryCodes
    .map((code) => String(code ?? '').trim().toUpperCase())
    .filter(Boolean);
  const year = Number(date.slice(0, 4));

  let best: HolidayPrice = { multiplier: 1 };

  const consider = (window: { label: string; multiplier: number; countries?: string[] }) => {
    if (!matchesCountries(window, countries)) return;
    if (window.multiplier > best.multiplier) {
      best = { multiplier: window.multiplier, label: window.label };
    }
  };

  for (const window of GLOBAL_RECURRING) {
    if (inRecurring(dayKey, window)) consider(window);
  }
  for (const window of REGIONAL_RECURRING) {
    if (inRecurring(dayKey, window)) consider(window);
  }

  const dated = [...DATED, thanksgivingWindow(year)];
  for (const window of dated) {
    if (date >= window.from && date <= window.to) consider(window);
  }

  return best;
}
