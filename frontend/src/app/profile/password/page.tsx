'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import ProtectedRoute from '@/components/ProtectedRoute';
import FormField from '@/components/FormField';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';

function PasswordContent() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword !== confirm) return setError('New passwords do not match.');
    if (newPassword === currentPassword) return setError('New password must be different.');
    setBusy(true);
    try {
      await api('/auth/change-password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setSuccess('Password changed successfully.');
      setCurrent(''); setNew(''); setConfirm('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-4 max-w-md animate-fade-in">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Change Password</h1>
          <p className="mt-1 text-sm text-slate-500">Enter your current password and choose a new one.</p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <ErrorBox message={error} />
          <SuccessBox message={success} />
          <FormField label="Current password" type="password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} required />
          <FormField
            label="New password"
            type="password"
            hint="8+ characters with at least one letter and one number."
            value={newPassword}
            onChange={(e) => setNew(e.target.value)}
            required
          />
          <FormField label="Confirm new password" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <button
            disabled={busy}
            className="rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Change password'}
          </button>
          <Link href="/profile" className="text-center text-sm font-medium text-blue-600 hover:underline">
            ← Back to profile
          </Link>
        </form>
      </div>
    </div>
  );
}

export default function PasswordPage() {
  return (
    <ProtectedRoute>
      <PasswordContent />
    </ProtectedRoute>
  );
}
