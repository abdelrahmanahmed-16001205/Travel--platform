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
  { label: 'Coptic Christmas', multiplier: 1.28, from: '01-06', to: '01-08', countries: ['EG'] },
  { label: 'Egypt Revolution Day', multiplier: 1.24, from: '01-24', to: '01-26', countries: ['EG'] },
  { label: 'Japan National Foundation Day', multiplier: 1.2, from: '02-10', to: '02-12', countries: ['JP'] },
  { label: 'Japan Emperor’s Birthday', multiplier: 1.2, from: '02-22', to: '02-24', countries: ['JP'] },
  { label: 'Sinai Liberation Day', multiplier: 1.22, from: '04-24', to: '04-26', countries: ['EG'] },
  { label: 'Labour Day', multiplier: 1.2, from: '04-30', to: '05-02', countries: ['EG', 'GB', 'FR', 'DE', 'IT', 'ES'] },
  { label: 'June 30 Revolution Day', multiplier: 1.24, from: '06-29', to: '07-01', countries: ['EG'] },
  { label: 'July 23 Revolution Day', multiplier: 1.24, from: '07-22', to: '07-24', countries: ['EG'] },
  { label: 'Armed Forces Day', multiplier: 1.24, from: '10-05', to: '10-07', countries: ['EG'] },
  { label: 'Coptic New Year (Nayrouz)', multiplier: 1.22, from: '09-10', to: '09-12', countries: ['EG'] },
  { label: 'National Day', multiplier: 1.22, from: '12-01', to: '12-03', countries: ['AE'] },
  { label: 'Australia Day', multiplier: 1.2, from: '01-25', to: '01-27', countries: ['AU'] },
  { label: 'Bastille Day', multiplier: 1.2, from: '07-13', to: '07-15', countries: ['FR'] },
  { label: 'Saudi National Day', multiplier: 1.22, from: '09-22', to: '09-24', countries: ['SA'] },
  { label: 'German Unity Day', multiplier: 1.2, from: '10-02', to: '10-04', countries: ['DE'] },
  { label: 'Qatar National Day', multiplier: 1.22, from: '12-17', to: '12-19', countries: ['QA'] },
  { label: 'Republic Day', multiplier: 1.2, from: '10-28', to: '10-30', countries: ['TR'] },
  { label: 'Italian Republic Day', multiplier: 1.2, from: '06-01', to: '06-03', countries: ['IT'] },
  { label: 'Spain National Day', multiplier: 1.2, from: '10-11', to: '10-13', countries: ['ES'] },
  { label: 'Canada Day', multiplier: 1.2, from: '06-30', to: '07-02', countries: ['CA'] },
  { label: 'Singapore National Day', multiplier: 1.2, from: '08-08', to: '08-10', countries: ['SG'] },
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
  // Approximate lunar-calendar public holidays; dates can move by a day with moon sighting.
  { label: 'Hijri New Year', multiplier: 1.2, from: '2026-06-16', to: '2026-06-17', countries: MUSLIM_MAJORITY },
  { label: 'Prophet’s Birthday', multiplier: 1.22, from: '2026-08-25', to: '2026-08-26', countries: MUSLIM_MAJORITY },
  { label: 'Hijri New Year', multiplier: 1.2, from: '2027-06-06', to: '2027-06-07', countries: MUSLIM_MAJORITY },
  { label: 'Prophet’s Birthday', multiplier: 1.22, from: '2027-08-15', to: '2027-08-16', countries: MUSLIM_MAJORITY },
  { label: 'Hijri New Year', multiplier: 1.2, from: '2028-05-26', to: '2028-05-27', countries: MUSLIM_MAJORITY },
  { label: 'Prophet’s Birthday', multiplier: 1.22, from: '2028-08-04', to: '2028-08-05', countries: MUSLIM_MAJORITY },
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

/** Orthodox Easter Sunday in Gregorian calendar (valid for contemporary years). */
function orthodoxEaster(year: number): string {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const value = d + e + 114;
  const julianMonth = Math.floor(value / 31);
  const julianDay = (value % 31) + 1;
  // The Julian/Gregorian calendar difference is 13 days through 2099.
  const gregorian = new Date(Date.UTC(year, julianMonth - 1, julianDay + 13));
  return gregorian.toISOString().slice(0, 10);
}

function egyptianMovableHolidays(year: number): Window[] {
  const easter = new Date(`${orthodoxEaster(year)}T00:00:00.000Z`);
  easter.setUTCDate(easter.getUTCDate() + 1); // Sham El-Nessim, Easter Monday
  const shamElNessim = easter.toISOString().slice(0, 10);
  const ramadan: Record<number, [string, string]> = {
    2025: ['2025-03-01', '2025-03-29'],
    2026: ['2026-02-18', '2026-03-19'],
    2027: ['2027-02-08', '2027-03-09'],
    2028: ['2028-01-28', '2028-02-26'],
    2029: ['2029-01-16', '2029-02-14'],
    2030: ['2030-01-06', '2030-02-04'],
  };
  const windows: Window[] = [{
    label: 'Sham El-Nessim',
    multiplier: 1.28,
    from: shamElNessim,
    to: shamElNessim,
    countries: ['EG'],
  }];
  const ramadanDates = ramadan[year];
  if (ramadanDates) {
    windows.push({
      label: 'Ramadan travel season',
      multiplier: 1.18,
      from: ramadanDates[0],
      to: ramadanDates[1],
      countries: ['EG'],
    });
  }
  return windows;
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

  const dated = [...DATED, thanksgivingWindow(year), ...egyptianMovableHolidays(year)];
  for (const window of dated) {
    if (date >= window.from && date <= window.to) consider(window);
  }

  return best;
}
