'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/itinerary';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import HotelReviews from '@/components/HotelReviews';

type HotelRef = { _id?: string; name?: string; city?: string; country?: string } | string;

type HotelBooking = {
  _id: string;
  reference?: string;
  status?: string;
  checkIn?: string;
  checkOut?: string;
  total?: number;
  hotelId?: HotelRef;
  rooms?: { roomName?: string; adults?: number; children?: number }[];
};

type MineResponse = {
  upcoming?: HotelBooking[];
  past?: HotelBooking[];
  cancelled?: HotelBooking[];
};

function hotelIdOf(booking: HotelBooking): string {
  if (!booking.hotelId) return '';
  return typeof booking.hotelId === 'string' ? booking.hotelId : booking.hotelId._id ?? '';
}

function hotelNameOf(booking: HotelBooking): string {
  if (!booking.hotelId) return 'Hotel stay';
  return typeof booking.hotelId === 'string' ? 'Hotel stay' : booking.hotelId.name ?? 'Hotel stay';
}

function BookingCard({ booking }: { booking: HotelBooking }) {
  const hotelId = hotelIdOf(booking);
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">{hotelNameOf(booking)}</h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              {booking.status ?? 'Booking'}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Reference {booking.reference ?? booking._id}</p>
          <p className="mt-1 text-sm text-slate-600">
            {formatDate(booking.checkIn)} to {formatDate(booking.checkOut)}
          </p>
          {(booking.rooms ?? []).length > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              {(booking.rooms ?? []).map((room) => room.roomName).filter(Boolean).join(', ')}
            </p>
          )}
        </div>
        <div className="text-right">
          {booking.total !== undefined && (
            <p className="text-sm font-semibold text-slate-900">{formatMoney(booking.total, 'USD')}</p>
          )}
          {hotelId && (
            <Link
              href={`/hotels/${hotelId}`}
              className="mt-2 inline-block text-xs font-semibold text-blue-600 transition hover:text-blue-800"
            >
              View hotel
            </Link>
          )}
        </div>
      </div>
      {booking.status === 'Completed' && hotelId && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <HotelReviews hotelId={hotelId} bookingId={booking._id} showList={false} compact />
        </div>
      )}
    </li>
  );
}

function BookingsContent() {
  const [data, setData] = useState<MineResponse>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api<MineResponse>('/hotel-bookings/mine');
      setData(res);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(load);
  }, []);

  if (loading) return <Loading text="Loading hotel bookings..." />;

  const upcoming = data.upcoming ?? [];
  const past = data.past ?? [];
  const cancelled = data.cancelled ?? [];

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Your stays</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Hotel bookings</h1>
          <p className="text-sm text-slate-500">Review a completed stay and read hotel responses.</p>
        </div>
        <Link
          href="/hotels"
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Browse hotels
        </Link>
      </div>

      <ErrorBox message={error} />

      <section className="mt-4">
        <h2 className="text-lg font-semibold text-slate-900">Upcoming stays</h2>
        {upcoming.length === 0 ? (
          <div className="mt-2">
            <EmptyState text="You have no upcoming hotel bookings." />
          </div>
        ) : (
          <ul className="mt-2 grid gap-4 lg:grid-cols-2">
            {upcoming.map((booking) => (
              <BookingCard key={booking._id} booking={booking} />
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Past stays</h2>
        <p className="text-sm text-slate-500">Completed stays can be reviewed once.</p>
        {past.length === 0 ? (
          <div className="mt-2">
            <EmptyState text="You have no past hotel bookings yet." />
          </div>
        ) : (
          <ul className="mt-2 grid gap-4">
            {past.map((booking) => (
              <BookingCard key={booking._id} booking={booking} />
            ))}
          </ul>
        )}
      </section>

      {cancelled.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900">Cancelled stays</h2>
          <ul className="mt-2 grid gap-4 lg:grid-cols-2">
            {cancelled.map((booking) => (
              <BookingCard key={booking._id} booking={booking} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function HotelBookingsPage() {
  return (
    <ProtectedRoute>
      <BookingsContent />
    </ProtectedRoute>
  );
}
