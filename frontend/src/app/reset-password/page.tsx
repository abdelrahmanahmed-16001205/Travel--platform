'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import FormField from '@/components/FormField';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import Loading from '@/components/Loading';

function Reset() {
  const token = useSearchParams().get('token') || '';
  const router = useRouter();
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) return setError('Missing reset token.');
    if (newPassword !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await api('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
      setSuccess('Password reset. Redirecting to login...');
      setTimeout(() => router.push('/login'), 1500);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reset password</h1>
          <p className="mt-1 text-sm text-slate-500">Choose a strong new password for your account.</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorBox message={error} />
          <SuccessBox message={success} />
          <FormField
            label="New password"
            type="password"
            hint="8+ characters with at least one letter and one number."
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
            required
          />
          <FormField
            label="Confirm password"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <button
            disabled={busy}
            className="rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? 'Resetting...' : 'Reset password'}
          </button>
          <Link href="/login" className="text-center text-sm font-medium text-blue-600 hover:underline">
            ← Back to login
          </Link>
        </form>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Reset />
    </Suspense>
  );
}
