import { API_BASE } from './api';

/**
 * Read public data on the server for static/ISR pages (REN1-REN3).
 * Failures return null so a laptop whose backend is not running yet can still
 * build; the client component then fetches the same data in the browser.
 */
export async function serverGet<T>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE}${path}`, { next: { revalidate } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
