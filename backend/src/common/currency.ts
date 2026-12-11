/**
 * The single platform currency (CFG / PAY-01).
 *
 * The project requires one platform currency: EGP. Every amount that is
 * charged, stored or rendered uses this currency unless a record explicitly
 * carries its own currency (for example an itinerary activity in USD).
 */
export function platformCurrencyCode(): string {
  const configured = process.env.PLATFORM_CURRENCY?.trim();
  return (configured || 'EGP').toUpperCase();
}

export function platformCurrencyLower(): string {
  return platformCurrencyCode().toLowerCase();
}

/** Format an amount with the platform currency, e.g. "EGP 1,000.00". */
export function formatPlatformMoney(amount: number): string {
  return `${platformCurrencyCode()} ${Number(amount).toFixed(2)}`;
}
