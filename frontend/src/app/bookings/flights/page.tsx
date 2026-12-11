'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/itinerary';
import {
  airlineOf,
  flightOf,
  formatDateTime,
  statusBadgeClass,
  type FlightBooking,
} from '@/lib/flights';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
import SuccessBox from '@/components/SuccessBox';

type MineResponse = {
  upcoming?: FlightBooking[];
  past?: FlightBooking[];
  cancelled?: FlightBooking[];
};

type Quote = { refundAmount?: number; refundPercent?: number };

function BookingCard({
  booking,
  onCancel,
  onQuote,
  quote,
}: {
  booking: FlightBooking;
  onCancel: (booking: FlightBooking) => void;
  onQuote: (booking: FlightBooking) => void;
  quote?: string;
}) {
  const flight = flightOf(booking);
  const airline = airlineOf(flight);
  const confirmed = booking.status === 'Confirmed';
  const pending = booking.status === 'Pending Payment';
  const holdActive = pending && !!booking.holdExpiresAt && new Date(booking.holdExpiresAt) > new Date();
  const manageable = confirmed && !!flight && new Date(flight.departureAt) > new Date();

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">
              {flight ? `${flight.departureAirport} → ${flight.arrivalAirport}` : 'Flight booking'}
            </h3>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass(booking.status)}`}>
              {booking.status}
            </span>
            {booking.paymentStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass(booking.paymentStatus)}`}>
                {booking.paymentStatus}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">Reference {booking.reference ?? booking._id}</p>
          {flight && (
            <p className="mt-1 text-sm text-slate-600">
              {airline.name} · {flight.flightNumber} · {formatDateTime(flight.departureAt)}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {booking.cabin} · {booking.seats} seat(s)
            {booking.seatNumbers && booking.seatNumbers.length > 0 ? ` · ${booking.seatNumbers.join(', ')}` : ''}
          </p>
          {pending && booking.holdExpiresAt && (
            <p className={`mt-2 rounded-lg px-3 py-2 text-xs font-medium ${holdActive ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700'}`}>
              {holdActive
                ? `Seats are held until ${formatDateTime(booking.holdExpiresAt)}.`
                : 'The seat hold has expired. Start a new booking to reserve seats again.'}
            </p>
          )}
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold text-slate-900">{formatMoney(booking.total ?? 0)}</p>
          <Link
            href={`/bookings/flights/${booking._id}`}
            className="mt-2 inline-block text-xs font-semibold text-blue-600 transition hover:text-blue-800"
          >
            Manage booking
          </Link>
        </div>
      </div>

      {quote && <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">Refund quote: {quote}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {pending && holdActive && (
          <Link
            href={`/payment/flight/${booking._id}${booking.paymentId ? `?retryPaymentId=${encodeURIComponent(booking.paymentId)}` : ''}`}
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            {booking.paymentStatus === 'Failed' ? 'Retry payment' : booking.paymentStatus === 'Pending' ? 'Resume payment' : 'Pay now'}
          </Link>
        )}
        {confirmed && (
          <Link
            href={`/bookings/flights/${booking._id}#ticket`}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            E-ticket
          </Link>
        )}
        {manageable && (
          <>
            <Link
              href={`/bookings/flights/${booking._id}#seats`}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Select seats
            </Link>
            <button
              type="button"
              onClick={() => onQuote(booking)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Check refund quote
            </button>
            <button
              type="button"
              onClick={() => onCancel(booking)}
              className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            >
              Cancel booking
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function FlightBookingsContent() {
  const [data, setData] = useState<MineResponse>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmBooking, setConfirmBooking] = useState<FlightBooking | null>(null);
  const [quotes, setQuotes] = useState<Record<string, string>>({});

  const load = async () => {
    try {
      const res = await api<MineResponse>('/flight-bookings/mine');
      setData(res);
      setError('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(load);
  }, []);

  const getQuote = async (booking: FlightBooking) => {
    try {
      const quote = await api<Quote>(`/flight-bookings/${booking._id}/refund-quote`);
      setQuotes((current) => ({
        ...current,
        [booking._id]: `${formatMoney(quote.refundAmount ?? 0)} (${quote.refundPercent ?? 0}%)`,
      }));
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };

  const cancelBooking = async () => {
    if (!confirmBooking) return;
    setBusy(true);
    setError('');
    try {
      await api(`/flight-bookings/${confirmBooking._id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      setSuccess('Your flight booking has been cancelled.');
      setConfirmBooking(null);
      await load();
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Loading flight bookings..." />;

  const upcoming = data.upcoming ?? [];
  const past = data.past ?? [];
  const cancelled = data.cancelled ?? [];
  const cancelledIds = new Set(cancelled.map((booking) => booking._id));
  const visiblePast = past.filter((booking) => !cancelledIds.has(booking._id));

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Your trips</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Flight bookings</h1>
          <p className="text-sm text-slate-500">Manage seats, tickets, flight changes and cancellations.</p>
        </div>
        <Link
          href="/flights"
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Browse flights
        </Link>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={success} />
      <ConfirmDialog
        open={!!confirmBooking}
        title="Cancel this flight booking?"
        message="We will release your seats and apply the airline cancellation policy. The refund is shown before you confirm."
        onCancel={() => setConfirmBooking(null)}
        onConfirm={() => void cancelBooking()}
        busy={busy}
        confirmLabel="Cancel booking"
      />

      <section className="mt-4">
        <h2 className="text-lg font-semibold text-slate-900">Upcoming flights</h2>
        {upcoming.length === 0 ? (
          <div className="mt-2">
            <EmptyState text="You have no upcoming flight bookings." />
          </div>
        ) : (
          <ul className="mt-2 grid gap-4 lg:grid-cols-2">
            {upcoming.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                onCancel={setConfirmBooking}
                onQuote={getQuote}
                quote={quotes[booking._id]}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Past flights</h2>
        {visiblePast.length === 0 ? (
          <div className="mt-2">
            <EmptyState text="You have no past flight bookings yet." />
          </div>
        ) : (
          <ul className="mt-2 grid gap-4">
            {visiblePast.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                onCancel={setConfirmBooking}
                onQuote={getQuote}
                quote={quotes[booking._id]}
              />
            ))}
          </ul>
        )}
      </section>

      {cancelled.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900">Cancelled flights</h2>
          <ul className="mt-2 grid gap-4 lg:grid-cols-2">
            {cancelled.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={booking}
                onCancel={setConfirmBooking}
                onQuote={getQuote}
                quote={quotes[booking._id]}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function FlightBookingsPage() {
  return (
    <ProtectedRoute>
      <FlightBookingsContent />
    </ProtectedRoute>
  );
}
