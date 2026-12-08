'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

type AuthUser = { _id?: string; id?: string; name?: string; email: string; role: string; assignedProviderId?: string };
export type User = AuthUser | null;

type AuthValue = {
  user: User;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthValue>({
  user: null,
  loading: true,
  refresh: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await api<AuthUser | { user: AuthUser }>('/auth/me');
      setUser('user' in res ? res.user : res);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch {}
    setUser(null);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [refresh]);

  return <Ctx.Provider value={{ user, loading, refresh, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
