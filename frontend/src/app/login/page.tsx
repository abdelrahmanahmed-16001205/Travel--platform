'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorMessage, safeNextUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ErrorBox from '@/components/ErrorBox';
import FormField from '@/components/FormField';
import Link from 'next/link';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();
  const router = useRouter();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await api<{ user?: { role?: string } }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await refresh();
      const nextParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') : null;
      const roleHome = (() => {
        switch (session?.user?.role) {
          case 'admin':
            return '/admin';
          case 'airline_moderator':
            return '/moderator/airline';
          case 'hotel_moderator':
            return '/moderator/hotel';
          default:
            return '/';
        }
      })();
      router.push(nextParam ? safeNextUrl(nextParam) : roleHome);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-md animate-fade-in">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to manage your bookings and itineraries.</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorBox message={error} />
          <FormField
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <FormField
            label="Password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="flex items-center justify-end">
            <Link href="/forgot-password" className="text-xs font-medium text-blue-600 hover:underline">
              Forgot password?
            </Link>
          </div>
          <button
            disabled={busy}
            className="rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-blue-600 hover:underline">
            Register
          </Link>
        </p>
      </div>
    </div>
  );
}
