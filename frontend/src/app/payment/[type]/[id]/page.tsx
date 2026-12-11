'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/itinerary';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import StripeCheckout from '@/components/StripeCheckout';

type CancellationTier = {
  daysBefore: number;
  refundPercent: number;
};

type BaggagePolicy = {
  freeBags?: number;
  bagWeightKg?: number;
  extraBagPrice?: number;
  maxExtraBags?: number;
  cabin?: string;
};

type TimingPolicy = {
  checkInTime?: string;
  checkOutTime?: string;
  acceptedPayments?: string[];
  notes?: string;
  checkIn?: string;
  checkOut?: string;
};

type PolicyResponse = {
  bookingType?: string;
  bookingId?: string;
  reference?: string;
  status?: string;
  total?: number;
  provider?: string;
  description?: string;
  baggage?: BaggagePolicy;
  cancellation?: CancellationTier[];
  timing?: TimingPolicy;
};

type PaymentIntentResponse = {
  mode?: 'demo' | 'stripe';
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

type FlightChangeQuote = {
  previousFlight: string;
  newFlight: string;
  previousCabin: string;
  cabin: string;
  previousTotal: number;
  newTotal: number;
  priceDifference: number;
};

function PolicyView({ data }: { data: PolicyResponse | null }) {
  if (!data) return null;

  const baggage = data.baggage && Object.keys(data.baggage).length > 0 ? data.baggage : null;
  const timing = data.timing && Object.keys(data.timing).length > 0 ? data.timing : null;
  const cancellation = [...(data.cancellation ?? [])].sort((a, b) => b.daysBefore - a.daysBefore);

  return (
    <div className="space-y-4">
      {/* Booking Overview Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50/80 to-sky-50/70 p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            {data.bookingType === 'hotel' ? '🏨 Hotel Reservation' : '✈ Flight Booking'}
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-slate-900">{data.provider ?? 'Travel Provider'}</p>
          <p className="text-xs text-slate-600">
            Reference: <span className="font-mono font-semibold text-slate-800">{data.reference ?? '—'}</span>
            {data.status ? ` · ${data.status}` : ''}
          </p>
        </div>
        {data.total !== undefined && (
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Due</p>
            <p className="text-2xl font-extrabold text-blue-700 tabular-nums">{formatMoney(data.total)}</p>
          </div>
        )}
      </div>

      {data.description && <p className="text-sm text-slate-600">{data.description}</p>}

      {/* Baggage Policy (Flights) */}
      {baggage && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">🧳 Baggage Allowance</h3>
            {baggage.cabin && (
              <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-bold text-blue-800">
                {baggage.cabin} Cabin
              </span>
            )}
          </div>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
            <li>
              <strong>Included checked baggage:</strong> {baggage.freeBags ?? 0} free bag
              {(baggage.freeBags ?? 0) === 1 ? '' : 's'}
              {baggage.bagWeightKg ? ` (up to ${baggage.bagWeightKg} kg per bag)` : ''}
            </li>
            <li>
              <strong>Extra baggage limit:</strong>{' '}
              {(baggage.maxExtraBags ?? 0) > 0
                ? `Up to ${baggage.maxExtraBags} additional bag${baggage.maxExtraBags === 1 ? '' : 's'} at ${formatMoney(baggage.extraBagPrice ?? 0)} per bag`
                : 'No extra checked bags permitted'}
            </li>
          </ul>
        </div>
      )}

      {/* Check-in / Check-out Timing & Notes (Hotels) */}
      {timing && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <h3 className="text-sm font-bold text-slate-900">🕒 Stay Schedule & House Rules</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(timing.checkIn || timing.checkInTime) && (
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Check-in</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {timing.checkIn ? formatDate(timing.checkIn) : 'Arrival day'} from {timing.checkInTime ?? '14:00'}
                </p>
              </div>
            )}
            {(timing.checkOut || timing.checkOutTime) && (
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/70">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Check-out</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {timing.checkOut ? formatDate(timing.checkOut) : 'Departure day'} before {timing.checkOutTime ?? '11:00'}
                </p>
              </div>
            )}
          </div>

          {timing.acceptedPayments && timing.acceptedPayments.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Accepted cards:</span>
              {timing.acceptedPayments.map((method) => (
                <span key={method} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                  {method}
                </span>
              ))}
            </div>
          )}

          {timing.notes && (
            <p className="mt-3 rounded-xl bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200/70">
              {timing.notes}
            </p>
          )}
        </div>
      )}

      {/* Cancellation & Refund Schedule */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <h3 className="text-sm font-bold text-slate-900">↩ Cancellation & Refund Policy</h3>
        {cancellation.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Standard provider refund terms apply.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {cancellation.map((tier) => {
              const badgeColor =
                tier.refundPercent >= 80
                  ? 'bg-emerald-100 text-emerald-800'
                  : tier.refundPercent > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800';
              const windowText =
                tier.daysBefore === 0
                  ? 'Less than 24 hours / on travel day'
                  : tier.daysBefore === 1
                    ? 'At least 1 day before departure/check-in'
                    : `At least ${tier.daysBefore} days before departure/check-in`;

              return (
                <li
                  key={`${tier.daysBefore}-${tier.refundPercent}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm ring-1 ring-slate-200/70"
                >
                  <span className="font-medium text-slate-700">{windowText}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeColor}`}>
                    {tier.refundPercent}% refund
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function PaymentContent() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [policies, setPolicies] = useState<PolicyResponse | null>(null);
  const [changeQuote, setChangeQuote] = useState<FlightChangeQuote | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [intent, setIntent] = useState<{ clientSecret: string; paymentId: string } | null>(null);

  useEffect(() => {
    if (type === 'flight-change') {
      const flightId = searchParams.get('flightId') ?? '';
      const cabin = searchParams.get('cabin') ?? '';
      const query = new URLSearchParams({ flightId, cabin });
      api<FlightChangeQuote>(`/payments/flight-change-quote/${id}?${query}`)
        .then(setChangeQuote)
        .catch((e) => setError(errorMessage(e)))
        .finally(() => setLoading(false));
      return;
    }
    api<PolicyResponse>(`/bookings/${type}/${id}/policies`)
      .then(setPolicies)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [type, id, searchParams]);

  const startPayment = async () => {
    setError('');
    setBusy(true);
    try {
      let res: PaymentIntentResponse;
      if (type === 'flight-change') {
        res = await api<PaymentIntentResponse>(`/payments/flight-change-intent/${id}`, {
          method: 'POST',
          body: JSON.stringify({
            flightId: searchParams.get('flightId'),
            cabin: searchParams.get('cabin'),
          }),
        });
      } else {
        await api(`/bookings/${type}/${id}/accept-policies`, {
          method: 'POST',
          body: JSON.stringify({ confirm: true }),
        });
        const retryPaymentId = searchParams.get('retryPaymentId');
        res = retryPaymentId
          ? await api<PaymentIntentResponse>(`/payments/${encodeURIComponent(retryPaymentId)}/retry`, { method: 'POST' })
          : await api<PaymentIntentResponse>('/payments', {
              method: 'POST',
              body: JSON.stringify({ bookingType: type, bookingId: id }),
            });
      }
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
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {type === 'flight-change' ? 'Complete your flight change' : searchParams.get('retryPaymentId') ? `Retry payment for your ${type} booking` : `Complete your ${type} booking`}
        </h1>
        <div className="mt-4 flex items-center gap-3 text-sm">
          <span className={`rounded-full px-3 py-1 font-semibold ${!intent ? 'bg-blue-600 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
            1. Review Policies
          </span>
          <span className="h-px flex-1 bg-slate-200" />
          <span className={`rounded-full px-3 py-1 font-semibold ${intent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
            2. Secure Payment
          </span>
        </div>
      </div>

      <ErrorBox message={error} />

      {!intent ? (
        <div className="mt-4 flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            {type === 'flight-change' ? '1. Review the fare difference' : '1. Review and accept policies'}
          </h2>
          {type === 'flight-change' && changeQuote ? (
            <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm">
              <p className="font-semibold text-slate-900">
                {changeQuote.previousFlight} ({changeQuote.previousCabin}) → {changeQuote.newFlight} ({changeQuote.cabin})
              </p>
              <div className="flex justify-between text-slate-600">
                <span>Current booking total</span><span>{formatMoney(changeQuote.previousTotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>New flight total</span><span>{formatMoney(changeQuote.newTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-blue-200 pt-3 font-bold text-blue-800">
                <span>Additional payment due</span><span>{formatMoney(changeQuote.priceDifference)}</span>
              </div>
            </div>
          ) : <PolicyView data={policies} />}
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 transition hover:bg-slate-100">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>
              {type === 'flight-change'
                ? 'I agree to pay the fare difference and change my flight.'
                : 'I have read and accept the cancellation, refund, and baggage/stay policies.'}
            </span>
          </label>
          <button
            onClick={startPayment}
            disabled={!accepted || busy || (type === 'flight-change' && !changeQuote)}
            className="rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Preparing checkout...' : searchParams.get('retryPaymentId') ? 'Accept and retry payment →' : 'Accept and continue to payment →'}
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">2. Complete payment</h2>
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
