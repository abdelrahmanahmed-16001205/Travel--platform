'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import FormField from '@/components/FormField';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [devToken, setDevToken] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess(''); setDevToken(''); setBusy(true);
    try {
      const res = await api<{ message?: string; devToken?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSuccess('If this email exists, a reset link has been sent.');
      if (res.devToken) setDevToken(res.devToken);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-md animate-fade-in">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Forgot password</h1>
          <p className="mt-1 text-sm text-slate-500">Enter your email and we&apos;ll generate a password reset link.</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorBox message={error} />
          <SuccessBox message={success} />
          {devToken && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-900">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-blue-700">
                Dev mode — reset token:
              </p>
              <code className="block break-all rounded-lg bg-white p-2 text-xs text-slate-700">{devToken}</code>
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="mt-2.5 inline-block font-semibold text-blue-600 hover:underline"
              >
                Click here to reset your password →
              </Link>
            </div>
          )}
          <FormField
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button
            disabled={busy}
            className="rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? 'Sending...' : 'Send reset link'}
          </button>
          <Link href="/login" className="text-center text-sm font-medium text-blue-600 hover:underline">
            ← Back to login
          </Link>
        </form>
      </div>
    </div>
  );
}
