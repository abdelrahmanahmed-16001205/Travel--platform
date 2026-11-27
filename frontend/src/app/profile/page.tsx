'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import { CURRENCIES } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import FormField from '@/components/FormField';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import Loading from '@/components/Loading';
import ConfirmDialog from '@/components/ConfirmDialog';

function ProfileContent() {
  const { refresh, logout } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ name: '', phone: '', preferredCurrency: '' });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api<{
          user?: { email?: string; role?: string; name?: string; phone?: string; preferredCurrency?: string; currency?: string };
          email?: string;
          role?: string;
          name?: string;
          phone?: string;
          preferredCurrency?: string;
          currency?: string;
        }>('/users/me');
        const u = res?.user ?? res;
        setEmail(u.email ?? '');
        setRole(u.role ?? '');
        setForm({
          name: u.name ?? '',
          phone: u.phone ?? '',
          preferredCurrency: u.preferredCurrency ?? u.currency ?? '',
        });
      } catch (e: unknown) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const body: Record<string, string> = {};
      Object.entries(form).forEach(([k, v]) => { if (v.trim() !== '') body[k] = v.trim(); });
      await api('/users/me', { method: 'PATCH', body: JSON.stringify(body) });
      await refresh();
      setSuccess('Profile updated successfully.');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async () => {
    setConfirmOpen(false);
    setError('');
    try {
      await api('/users/me', { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
      await logout();
      router.push('/');
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };

  if (loading) return <Loading text="Loading profile..." />;

  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Profile</h1>
          <p className="mt-1 text-sm text-slate-500">{email}</p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-700">
          {role.replace('_', ' ')}
        </span>
      </div>

      <form onSubmit={save} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Personal details</h2>
        <ErrorBox message={error} />
        <SuccessBox message={success} />
        <FormField label="Email" value={email} disabled readOnly />
        <FormField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <FormField label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="currency" className="text-sm font-medium text-slate-700">Preferred currency</label>
          <select
            id="currency"
            value={form.preferredCurrency}
            onChange={(e) => setForm({ ...form, preferredCurrency: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            <option value="">Select currency</option>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.symbol} {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
        <button
          disabled={saving}
          className="mt-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Security & Account</h2>
          <p className="text-sm text-slate-500">Update your password or deactivate your account.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/profile/password"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Change password
          </Link>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100"
          >
            Deactivate my account
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Deactivate account?"
        message="Your account will be deactivated and you will be logged out."
        onConfirm={deactivate}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}
