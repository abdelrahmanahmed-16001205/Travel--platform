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
  // Images uploaded since evaluation readiness are stored in the shared
  // database and served by each backend at /api/uploads/image/<id>.
  if (path.startsWith('/api/uploads/')) return `${API_BASE.replace(/\/api\/?$/, '')}${path}`;
  return path;
}

let inFlightRefresh: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const send = () =>
    fetch(`${BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });

  let res: Response;
  try {
    res = await send();
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }

  if (res.status === 401 && !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix))) {
    const refreshed = await refreshSession();
    if (refreshed) {
      try {
        res = await send();
      } catch {
        throw new Error('Cannot reach the server. Check your connection.');
      }
    } else if (typeof window !== 'undefined' && path !== '/auth/me') {
      window.dispatchEvent(new Event('auth:expired'));
    }
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(toMessage(data));
  return data as T;
}

export function loginRedirectUrl(next?: string): string {
  if (typeof window === 'undefined' && !next) return '/login';
  const target = next ?? `${window.location.pathname}${window.location.search}`;
  return target && !target.startsWith('/login') ? `/login?next=${encodeURIComponent(target)}` : '/login';
}

export function safeNextUrl(raw?: string | null): string {
  if (!raw) return '/';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}
