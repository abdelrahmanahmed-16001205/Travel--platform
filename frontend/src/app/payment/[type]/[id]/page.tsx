'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import StripeCheckout from '@/components/StripeCheckout';

type PaymentIntentResponse = {
  clientSecret?: string;
  client_secret?: string;
  paymentId?: string;
  _id?: string;
  id?: string;
  payment?: {
    clientSecret?: string;
    _id?: string;
    id?: string;
  };
};

function PolicyView({ data }: { data: unknown }) {
  if (data == null) return null;
  if (typeof data !== 'object') return <p className="text-sm text-slate-700">{String(data)}</p>;
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {Object.entries(data as Record<string, unknown>).map(([key, value]) => (
        <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <dt className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {key.replace(/([A-Z])/g, ' $1')}
          </dt>
          <dd className="text-sm text-slate-800">
            {typeof value === 'object' ? (
              <pre className="whitespace-pre-wrap font-mono text-xs text-slate-700">{JSON.stringify(value, null, 2)}</pre>
            ) : (
              String(value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PaymentContent() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const router = useRouter();
  const [policies, setPolicies] = useState<unknown>(null);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [intent, setIntent] = useState<{ clientSecret: string; paymentId: string } | null>(null);

  useEffect(() => {
    api(`/bookings/${type}/${id}/policies`)
      .then(setPolicies)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [type, id]);

  const startPayment = async () => {
    setError('');
    setBusy(true);
    try {
      await api(`/bookings/${type}/${id}/accept-policies`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      const res = await api<PaymentIntentResponse>('/payments', {
        method: 'POST',
        body: JSON.stringify({ bookingType: type, bookingId: id }),
      });
      const clientSecret = res.clientSecret ?? res.client_secret ?? res.payment?.clientSecret;
      const paymentId = res.paymentId ?? res.payment?._id ?? res.payment?.id ?? res._id ?? res.id;
      if (!clientSecret || !paymentId) throw new Error('Payment could not be started. Please try again.');
      setIntent({ clientSecret, paymentId });
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Loading policies..." />;

  return (
    <div className="mx-auto max-w-2xl animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Complete your {type} booking</h1>
        <div className="mt-4 flex items-center gap-3 text-sm">
          <span className={`rounded-full px-3 py-1 font-semibold ${!intent ? 'bg-blue-600 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
            1. Review Policies
          </span>
          <span className="h-px flex-1 bg-slate-200" />
          <span className={`rounded-full px-3 py-1 font-semibold ${intent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
            2. Pay with Stripe
          </span>
        </div>
      </div>

      <ErrorBox message={error} />

      {!intent ? (
        <div className="mt-4 flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">1. Review and accept policies</h2>
          <PolicyView data={policies} />
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 transition hover:bg-slate-100">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>I have read and accept the cancellation, refund and baggage/hotel policies.</span>
          </label>
          <button
            onClick={startPayment}
            disabled={!accepted || busy}
            className="rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Please wait...' : 'Accept and continue to payment'}
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">2. Pay securely with Stripe</h2>
          <StripeCheckout
            clientSecret={intent.clientSecret}
            paymentId={intent.paymentId}
            onDone={() => router.push(`/payments/${intent.paymentId}`)}
          />
        </div>
      )}
    </div>
  );
}

export default function PaymentPage() {
  return (
    <ProtectedRoute>
      <PaymentContent />
    </ProtectedRoute>
  );
}
