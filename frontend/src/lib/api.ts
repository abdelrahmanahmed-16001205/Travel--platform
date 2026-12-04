export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
const BASE = API_BASE;

function toMessage(data: unknown): string {
  if (!data || typeof data !== 'object') return 'Something went wrong';
  const payload = data as Record<string, unknown>;
  const m = payload.message ?? payload.error;
  if (Array.isArray(m)) return m.join(', ');
  if (typeof m === 'string') return m;
  if (m && typeof m === 'object') {
    const message = (m as Record<string, unknown>).message;
    if (typeof message === 'string') return message;
    return JSON.stringify(m);
  }
  return 'Something went wrong';
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

/** Resolve a backend-relative asset path (for example an uploaded image). */
export function assetUrl(path?: string | null): string {
  if (!path) return '';
  if (/^(https?:)?\/\//i.test(path) || path.startsWith('data:') || path.startsWith('blob:')) return path;
  if (path.startsWith('/uploads/')) return `${API_BASE.replace(/\/api\/?$/, '')}${path}`;
  return path;
}

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(toMessage(data));
  return data as T;
}