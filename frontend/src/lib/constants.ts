/** Common currencies and countries used across the platform */

/** The single platform currency (CFG / PAY-01). */
export const PLATFORM_CURRENCY = process.env.NEXT_PUBLIC_PLATFORM_CURRENCY?.trim().toUpperCase() || 'EGP';

export const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD' },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QR' },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD' },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'JD' },
];

export const COUNTRIES = [
  { code: 'CAI', name: 'Cairo', country: 'Egypt' },
  { code: 'SSH', name: 'Sharm El Sheikh', country: 'Egypt' },
  { code: 'DXB', name: 'Dubai', country: 'United Arab Emirates' },
  { code: 'DOH', name: 'Doha', country: 'Qatar' },
  { code: 'RUH', name: 'Riyadh', country: 'Saudi Arabia' },
  { code: 'IST', name: 'Istanbul', country: 'Turkey' },
  { code: 'LHR', name: 'London', country: 'United Kingdom' },
  { code: 'CDG', name: 'Paris', country: 'France' },
  { code: 'FRA', name: 'Frankfurt', country: 'Germany' },
  { code: 'FCO', name: 'Rome', country: 'Italy' },
  { code: 'BCN', name: 'Barcelona', country: 'Spain' },
  { code: 'JFK', name: 'New York', country: 'United States' },
  { code: 'YYZ', name: 'Toronto', country: 'Canada' },
  { code: 'HND', name: 'Tokyo', country: 'Japan' },
  { code: 'SIN', name: 'Singapore', country: 'Singapore' },
  { code: 'SYD', name: 'Sydney', country: 'Australia' },
];
