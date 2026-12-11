'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import { PLATFORM_CURRENCY } from '@/lib/constants';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import StripeCheckout from '@/components/StripeCheckout';

type PaymentInfo = {
  status?: string;
  amount?: number;
  currency?: string;
  createdAt?: string;
  bookingType?: string;
  type?: string;
  bookingModel?: 'FlightBooking' | 'HotelBooking';
  bookingId?: string;
  booking?: string | { _id?: string; id?: string };
  refundId?: string | null;
  refund?: string | { _id?: string; id?: string } | null;
  flightChange?: { newFlightId: string; cabin?: string; newTotal?: number } | null;
};

type PaymentResponse = PaymentInfo & {
  payment?: PaymentInfo & { clientSecret?: string; paymentId?: string };
  clientSecret?: string;
  client_secret?: string;
  paymentId?: string;
};

const colors: Record<string, string> = {
  succeeded: 'bg-emerald-100 text-emerald-700',
  paid: 'bg-emerald-100 text-emerald-700',
  confirmed: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-amber-100 text-amber-700',
  processing: 'bg-amber-100 text-amber-700',
  failed: 'bg-red-100 text-red-700',
  expired: 'bg-red-100 text-red-700',
  refunded: 'bg-blue-100 text-blue-700',
};

function StatusContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [payment, setPayment] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [retrySecret, setRetrySecret] = useState('');
  const [retryPaymentId, setRetryPaymentId] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<PaymentResponse>(`/payments/${id}`);
      setPayment(res?.payment ?? res);
      setError('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    api<PaymentResponse>(`/payments/${id}`)
      .then((res) => {
        if (!active) return;
        setPayment(res.payment ?? res);
        setError('');
      })
      .catch((e: unknown) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  const status = String(payment?.status ?? '').toLowerCase();
  useEffect(() => {
    if (!['pending', 'processing', 'requires_action'].includes(status)) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [status, load]);

  const retry = async () => {
    setRetrying(true);
    setError('');
    try {
      const res = await api<PaymentResponse>(`/payments/${id}/retry`, { method: 'POST' });
      const secret = res.clientSecret ?? res.client_secret ?? res.payment?.clientSecret;
      if (secret) {
        setRetrySecret(secret);
        setRetryPaymentId(res.paymentId ?? res.payment?.paymentId ?? id);
      } else {
        await load();
      }
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setRetrying(false);
    }
  };

  if (loading) return <Loading text="Loading payment..." />;
  if (!payment) return <ErrorBox message={error || 'Payment not found.'} />;

  const refund = payment.refundId ?? payment.refund;
  const refundId = typeof refund === 'string' ? refund : refund?._id ?? refund?.id;
  const bookingType = payment.bookingType
    ?? payment.type
    ?? (payment.flightChange
      ? 'flight change'
      : payment.bookingModel === 'FlightBooking' ? 'flight' : payment.bookingModel === 'HotelBooking' ? 'hotel' : undefined);
  const booking = payment.booking;
  const bookingId = payment.bookingId ?? (typeof booking === 'string' ? booking : booking?._id ?? booking?.id);
  const canRetry = ['failed', 'expired'].includes(status);

  return (
    <div className="mx-auto max-w-lg animate-fade-in">
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-900">Payment Status</h1>
      <ErrorBox message={error} />

      <div className="mt-4 flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <span className="text-sm text-slate-500">Status</span>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${colors[status] || 'bg-slate-100 text-slate-700'}`}>
            {payment.status}
          </span>
        </div>
        {payment.amount != null && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Amount</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {String(payment.currency || PLATFORM_CURRENCY).toUpperCase()} {(Number(payment.amount) / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        )}
        {bookingType && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Booking type</span>
            <span className="font-medium capitalize text-slate-800">{bookingType}</span>
          </div>
        )}
        {payment.createdAt && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Date</span>
            <span className="text-slate-700">{new Date(payment.createdAt).toLocaleString()}</span>
          </div>
        )}
        {payment.flightChange && (
          <p className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            Once this fare-difference payment succeeds, your booking will update to the new flight automatically.
          </p>
        )}
        {['pending', 'processing'].includes(status) && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800">
            Waiting for payment confirmation... this page updates automatically.
          </p>
        )}
      </div>

      {canRetry && !retrySecret && (
        <button
          onClick={retry}
          disabled={retrying}
          className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50"
        >
          {retrying ? 'Please wait...' : 'Retry payment'}
        </button>
      )}

      {retrySecret && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <StripeCheckout
            clientSecret={retrySecret}
            paymentId={retryPaymentId || id}
            onDone={() => router.push(`/payments/${retryPaymentId || id}`)}
          />
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3 text-sm font-semibold">
        {(bookingType === 'flight' || payment.flightChange) && bookingId && typeof bookingId === 'string' && (
          <Link
            href={`/bookings/flights/${bookingId}`}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-white shadow-xs transition hover:bg-blue-700"
          >
            View E-Ticket & Seats →
          </Link>
        )}
        {bookingType === 'hotel' && (
          <Link
            href="/bookings/hotels"
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-white shadow-xs transition hover:bg-blue-700"
          >
            View Hotel Reservation →
          </Link>
        )}
        {refundId && typeof refundId === 'string' && (
          <Link href={`/refunds/${refundId}`} className="rounded-xl border border-slate-300 px-4 py-2.5 text-blue-600 hover:bg-slate-50">
            View refund →
          </Link>
        )}
        <Link href="/bookings" className="rounded-xl border border-slate-300 px-4 py-2.5 text-slate-700 hover:bg-slate-50">
          All bookings
        </Link>
      </div>
    </div>
  );
}

export default function PaymentStatusPage() {
  return (
    <ProtectedRoute>
      <StatusContent />
    </ProtectedRoute>
  );
}
