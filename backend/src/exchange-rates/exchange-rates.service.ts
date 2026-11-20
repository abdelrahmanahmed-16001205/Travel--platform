import {
  BadRequestException, Injectable, Logger, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type FxLatestResponse = {
  success?: boolean;
  base?: string;
  date?: string;
  timestamp?: number;
  rates?: Record<string, number>;
  error?: { code?: number; message?: string };
};

type FxCurrenciesResponse = Record<string, string> | { success?: boolean; currencies?: Record<string, string> };

type CachedRates = {
  rates: Record<string, number>;
  date: string;
  timestamp: number;
  fetchedAt: number;
  stale: boolean;
};

/**
 * FXRatesAPI integration.
 *
 * The public `latest`, `convert` and `currencies` endpoints of fxratesapi.com
 * are used through the backend only, so credentials (when configured through
 * FXRATES_API_KEY) never reach the frontend. Rates are cached per base
 * currency; a previously cached snapshot is reused if the provider is
 * temporarily unavailable, and a clear 503 is returned when no snapshot can
 * be obtained at all.
 */
@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger(ExchangeRatesService.name);
  private readonly cache = new Map<string, CachedRates>();
  private readonly baseUrl = 'https://api.fxratesapi.com';
  private readonly ttlMs = 30 * 60 * 1000;
  private readonly apiKey?: string;
  private supportedCurrencies: string[] | null = null;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('FXRATES_API_KEY')?.trim() || undefined;
  }

  /** Normalise and validate an ISO-4217 currency code before any API call. */
  validateCode(value: string | undefined, label: string): string {
    const code = (value ?? '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      throw new BadRequestException(`${label} must be a three-letter ISO currency code (for example USD)`);
    }
    return code;
  }

  async supported(): Promise<string[]> {
    if (this.supportedCurrencies?.length) return this.supportedCurrencies;
    try {
      const body = await this.request<FxCurrenciesResponse>('/currencies');
      const codes = 'currencies' in body && body.currencies
        ? Object.keys(body.currencies)
        : Object.keys(body);
      const filtered = codes.filter((code) => /^[A-Z]{3}$/.test(code)).sort();
      if (filtered.length) this.supportedCurrencies = filtered;
      return filtered;
    } catch (error) {
      this.logger.warn(`Could not refresh FX currency list: ${String(error)}`);
      // A static fallback keeps validation useful while the provider is down.
      return ['USD', 'EUR', 'GBP', 'EGP', 'AED', 'SAR', 'JPY', 'CAD', 'AUD', 'CHF', 'TRY', 'INR', 'CNY'];
    }
  }

  async getRates(baseInput: string, requestedInput?: string) {
    const base = this.validateCode(baseInput, 'Base currency');
    const requested = this.parseList(requestedInput);
    const supported = await this.supported();
    for (const code of [base, ...requested]) {
      if (!supported.includes(code)) {
        throw new BadRequestException(`Unsupported currency code: ${code}`);
      }
    }

    const snapshot = await this.snapshot(base);
    const rates = requested.length
      ? Object.fromEntries(requested.map((code) => [code, snapshot.rates[code]]))
      : { ...snapshot.rates };
    const missing = requested.filter((code) => !Number.isFinite(rates[code]));
    if (missing.length) {
      throw new ServiceUnavailableException(`Exchange rate unavailable for: ${missing.join(', ')}`);
    }
    return {
      base,
      date: snapshot.date,
      timestamp: snapshot.timestamp,
      stale: snapshot.stale,
      provider: 'FXRatesAPI',
      rates,
    };
  }

  /** Convert an amount using mid-market rates retrieved from FXRatesAPI. */
  async convert(amountInput: number | string, fromInput: string, toInput: string) {
    const amount = Number(amountInput);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException('Enter a non-negative amount to convert');
    }
    const from = this.validateCode(fromInput, 'Source currency');
    const to = this.validateCode(toInput, 'Target currency');
    if (from === to) {
      return { amount, from, to, rate: 1, result: amount, date: null, provider: 'FXRatesAPI' };
    }
    const snapshot = await this.snapshot('USD');
    const fromRate = snapshot.rates[from];
    const toRate = snapshot.rates[to];
    if (!Number.isFinite(fromRate) || !Number.isFinite(toRate)) {
      throw new ServiceUnavailableException(`Exchange rate unavailable for ${!Number.isFinite(fromRate) ? from : to}`);
    }
    const rate = toRate / fromRate;
    return {
      amount, from, to,
      rate: Math.round(rate * 1_000_000) / 1_000_000,
      result: Math.round(amount * rate * 100) / 100,
      date: snapshot.date,
      stale: snapshot.stale,
      provider: 'FXRatesAPI',
    };
  }

  /** Fetch all rates for a base, preferring a fresh response over cached data. */
  private async snapshot(base: string): Promise<CachedRates> {
    const cached = this.cache.get(base);
    if (cached && Date.now() - cached.fetchedAt < this.ttlMs) return cached;
    try {
      const body = await this.request<FxLatestResponse>(`/latest?base=${encodeURIComponent(base)}`);
      if (!body.success || !body.rates || typeof body.rates !== 'object') {
        throw new Error(body.error?.message ?? 'The exchange-rate provider returned no rates');
      }
      const fresh: CachedRates = {
        rates: body.rates,
        date: body.date ?? new Date().toISOString(),
        timestamp: body.timestamp ?? Math.floor(Date.now() / 1000),
        fetchedAt: Date.now(),
        stale: false,
      };
      this.cache.set(base, fresh);
      return fresh;
    } catch (error) {
      if (cached) return { ...cached, stale: true };
      throw new ServiceUnavailableException(
        `Exchange rates are currently unavailable: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private parseList(value?: string): string[] {
    if (!value?.trim()) return [];
    const codes = value.split(',').map((item) => this.validateCode(item, 'Currency code'));
    if (new Set(codes).size !== codes.length) {
      throw new BadRequestException('List each currency only once');
    }
    return codes;
  }

  private async request<T>(pathAndQuery: string): Promise<T> {
    const url = new URL(`${this.baseUrl}${pathAndQuery}`);
    if (this.apiKey) url.searchParams.set('api_key', this.apiKey);
    const response = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`FXRatesAPI responded with HTTP ${response.status}`);
    return (await response.json()) as T;
  }
}
