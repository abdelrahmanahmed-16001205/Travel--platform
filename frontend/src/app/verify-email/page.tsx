'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import FormField from '@/components/FormField';

function Verify() {
  const params = useSearchParams();
  const tokenFromUrl = params.get('token');
  const verifiedTokenRef = useRef<string | null>(null);

  const [state, setState] = useState<'loading' | 'ok' | 'error' | 'idle'>(
    tokenFromUrl ? 'loading' : 'idle',
  );
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [devToken, setDevToken] = useState('');

  /* Auto-verify once per token (prevents React StrictMode double-call consuming single-use token) */
  useEffect(() => {
    if (!tokenFromUrl || verifiedTokenRef.current === tokenFromUrl) return;
    verifiedTokenRef.current = tokenFromUrl;
    api(`/auth/verify-email?token=${encodeURIComponent(tokenFromUrl)}`)
      .then(() => setState('ok'))
      .catch((e: unknown) => {
        setError(errorMessage(e));
        setState('error');
      });
  }, [tokenFromUrl]);

  const resend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResending(true);
    setError('');
    setResendMsg('');
    setDevToken('');
    try {
      const res = await api<{ devToken?: string; message?: string }>(
        '/auth/email/verify/resend',
        { method: 'POST', body: JSON.stringify({ email }) },
      );
      setResendMsg(res.message ?? 'Verification email sent.');
      if (res.devToken) {
        setDevToken(res.devToken);
      }
      setState('idle');
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  };

  if (state === 'loading') return <Loading text="Verifying your email..." />;

  return (
    <div className="mx-auto mt-6 max-w-md animate-fade-in">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Email verification
        </h1>

        {state === 'ok' && (
          <SuccessBox message="Your email is verified. You can now log in." />
        )}

        {state === 'error' && <ErrorBox message={error} />}

        {state !== 'ok' && (
          <form onSubmit={resend} className="flex flex-col gap-3">
            <p className="text-sm text-slate-500">
              {state === 'error'
                ? 'The token may have expired or already been used. Enter your email to get a new verification link:'
                : 'Enter your email address to receive a new verification link:'}
            </p>
            <FormField
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={resending}
              className="rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-[0.99] disabled:opacity-50"
            >
              {resending ? 'Sending…' : 'Resend verification email'}
            </button>
          </form>
        )}

        {resendMsg && !devToken && <SuccessBox message={resendMsg} />}

        {devToken && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-900">
            <SuccessBox message="Verification link generated!" />
            <p className="mb-1 mt-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
              Dev mode — verification token:
            </p>
            <code className="block break-all rounded-lg bg-white p-2 text-xs text-slate-700">
              {devToken}
            </code>
            <Link
              href={`/verify-email?token=${encodeURIComponent(devToken)}`}
              className="mt-2.5 inline-block font-semibold text-blue-600 hover:underline"
            >
              Verify email →
            </Link>
          </div>
        )}

        <Link
          href="/login"
          className="mt-2 inline-block text-center rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Go to login →
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Verify />
    </Suspense>
  );
}
