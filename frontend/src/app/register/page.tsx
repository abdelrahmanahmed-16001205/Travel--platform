'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import FormField from '@/components/FormField';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [devToken, setDevToken] = useState('');
  const router = useRouter();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDevToken('');
    setBusy(true);
    try {
      const res = await api<{ devToken?: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, termsAccepted }),
      });
      if (res.devToken) {
        setDevToken(res.devToken);
      } else {
        router.push('/login');
      }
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create an account</h1>
          <p className="mt-1 text-sm text-slate-500">Join Travel Platform to book flights, hotels, and trips.</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorBox message={error} />
          {devToken && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-900">
              <SuccessBox message="Account created! Verify your email to continue." />
              <p className="mb-1 mt-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
                Dev mode — verification token:
              </p>
              <code className="block break-all rounded-lg bg-white p-2 text-xs text-slate-700">{devToken}</code>
              <div className="mt-2.5 flex flex-wrap gap-3">
                <Link href={`/verify-email?token=${encodeURIComponent(devToken)}`} className="font-semibold text-blue-600 hover:underline">
                  Verify email →
                </Link>
                <Link href="/login" className="font-medium text-slate-600 hover:underline">
                  Go to login →
                </Link>
              </div>
            </div>
          )}
          <FormField
            label="Full name"
            placeholder="Nour Hassan"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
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
            placeholder="8+ characters with a letter and number"
            hint="At least 8 characters, including 1 letter and 1 number."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              required
            />
            <span>I accept the terms and privacy policy</span>
          </label>
          <button
            disabled={busy}
            className="rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? 'Creating...' : 'Register'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-blue-600 hover:underline">
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}
