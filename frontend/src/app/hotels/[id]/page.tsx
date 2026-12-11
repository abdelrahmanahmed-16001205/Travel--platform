'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { api, assetUrl, errorMessage, loginRedirectUrl } from '@/lib/api';
import { defaultTravelDate } from '@/lib/destinations';
import { cityName, formatMoney, type HotelSuggestion } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import FavouriteButton from '@/components/FavouriteButton';
import HotelReviews from '@/components/HotelReviews';
import { useAuth } from '@/context/AuthContext';

type Room = {
  _id?: string;
  roomId?: string;
  roomName: string;
  type?: string;
  beds?: number;
  maxOccupancy?: number;
  pricePerNight?: number;
  active?: boolean;
  available?: boolean;
  reasons?: string[];
};

type Hotel = HotelSuggestion & {
  address?: string;
  description?: string;
  amenities?: string[];
  checkInTime?: string;
  checkOutTime?: string;
  rooms?: Room[];
  ratingCount?: number;
  policyNotes?: string;
  acceptedPayments?: string[];
  cancellationTiers?: { daysBefore: number; refundPercent: number }[];
};

type GuestChoice = { selected: boolean; adults: number; children: number };
const field = 'rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none';

function HotelDetailContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [choices, setChoices] = useState<Record<string, GuestChoice>>({});
  const [checkIn, setCheckIn] = useState(() => searchParams.get('checkIn') || defaultTravelDate(1));
  const [checkOut, setCheckOut] = useState(() => searchParams.get('checkOut') || defaultTravelDate(4));
  const [guests, setGuests] = useState(() => searchParams.get('guests') || '1');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const searchRooms = useCallback(
    async (targetIn = checkIn, targetOut = checkOut, targetGuests = guests) => {
      setError('');
      setSuccess('');
      if (!targetIn || !targetOut || targetOut <= targetIn) {
        setError('Choose a valid check-in and a check-out date after check-in.');
        return;
      }
      if (new Date(`${targetIn}T00:00:00`) < new Date(new Date().toDateString())) {
        setError('Check-in cannot be in the past.');
        return;
      }
      setSearching(true);
      try {
        const result = await api<{ rooms: Room[] }>(
          `/hotels/${id}/rooms/available?${new URLSearchParams({
            checkIn: targetIn,
            checkOut: targetOut,
            guests: String(Math.max(1, Number(targetGuests) || 1)),
          })}`,
        );
        const open = result.rooms.filter((r) => r.available);
        setRooms(open);
        setChoices(
          Object.fromEntries(
            open.map((r) => [
              r.roomId ?? r._id ?? r.roomName,
              { selected: false, adults: Math.max(1, Number(targetGuests) || 1), children: 0 },
            ]),
          ),
        );
        if (!open.length) setSuccess('No rooms are available for these dates and guest count.');
      } catch (e: unknown) {
        setError(errorMessage(e));
      } finally {
        setSearching(false);
      }
    },
    [id, checkIn, checkOut, guests],
  );

  useEffect(() => {
    let live = true;
    api<Hotel>(`/hotels/${id}`)
      .then((h) => {
        if (live) {
          setHotel(h);
          void searchRooms();
        }
      })
      .catch((e: unknown) => {
        if (live) setError(errorMessage(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const selected = useMemo(
    () => rooms.filter((r) => choices[r.roomId ?? r._id ?? '']?.selected),
    [rooms, choices],
  );
  const nights =
    checkIn && checkOut
      ? Math.max(0, Math.round((new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) / 86400000))
      : 0;
  const total = selected.reduce((sum, room) => sum + (room.pricePerNight ?? 0) * nights, 0);

  const reserve = async () => {
    setError('');
    if (!user) {
      router.push(loginRedirectUrl());
      return;
    }
    if (!selected.length) {
      setError('Select at least one room.');
      return;
    }
    if (!accepted) {
      setError('Accept the hotel policies before continuing.');
      return;
    }
    const invalid = selected.some((r) => {
      const c = choices[r.roomId ?? r._id ?? ''];
      return c.adults < 1 || c.adults + c.children > (r.maxOccupancy ?? 1);
    });
    if (invalid) {
      setError('Each selected room needs at least one adult and cannot exceed its maximum occupancy.');
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ _id?: string; bookingId?: string }>('/hotel-bookings/hold', {
        method: 'POST',
        body: JSON.stringify({
          hotelId: id,
          checkIn,
          checkOut,
          policiesAccepted: true,
          rooms: selected.map((r) => {
            const c = choices[r.roomId ?? r._id ?? ''];
            return { roomId: r.roomId ?? r._id, adults: c.adults, children: c.children };
          }),
        }),
      });
      const bookingId = result.bookingId ?? result._id;
      if (!bookingId) throw new Error('The reservation was created but its booking ID was not returned.');
      router.push(`/payment/hotel/${bookingId}`);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Loading hotel..." />;
  if (!hotel) {
    return (
      <div className="space-y-4">
        <ErrorBox message={error || 'This hotel is not available.'} />
        <Link href="/hotels" className="text-sm font-semibold text-blue-600">
          Back to hotels
        </Link>
      </div>
    );
  }

  const photos = hotel.photos && hotel.photos.length > 0
    ? hotel.photos
    : ['/hotel-photos/palace-pool.svg', '/hotel-photos/modern-suite.svg', '/hotel-photos/boutique-courtyard.svg'];

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/hotels" className="text-sm font-semibold text-blue-600 hover:underline">
          ← Back to hotels
        </Link>
        {hotel.country && (
          <Link
            href={`/explore`}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300"
          >
            🌍 Explore {cityName(hotel.city ?? '')} on Map
          </Link>
        )}
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Hotel details</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">{hotel.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {hotel.address ? `${hotel.address}, ` : ''}
            {cityName(hotel.city ?? '')}
            {hotel.country ? `, ${hotel.country}` : ''}
          </p>
          <p className="mt-1 text-sm text-amber-600">
            {'★'.repeat(hotel.stars ?? 0)}{' '}
            <span className="text-slate-600">
              {hotel.averageRating?.toFixed(1) ?? 'No rating'} / 5 · {hotel.ratingCount ?? 0} reviews
            </span>
          </p>
        </div>
        <FavouriteButton targetType="hotel" targetId={id} />
      </header>

      <ErrorBox message={error} />
      <SuccessBox message={success} />

      <div className="grid gap-3 sm:grid-cols-3">
        <img
          src={assetUrl(photos[0])}
          alt={hotel.name}
          onError={(e) => {
            e.currentTarget.src = '/hotel-photos/palace-pool.svg';
          }}
          className="h-72 w-full rounded-2xl object-cover sm:col-span-2"
        />
        <div className="grid gap-3">
          {(photos.length > 1 ? photos.slice(1, 3) : ['/hotel-photos/modern-suite.svg', '/hotel-photos/boutique-courtyard.svg']).map((p, i) => (
            <img
              key={`${p}-${i}`}
              src={assetUrl(p)}
              alt={`${hotel.name} ${i + 2}`}
              onError={(e) => {
                e.currentTarget.src = '/hotel-photos/modern-suite.svg';
              }}
              className="h-34 w-full rounded-2xl object-cover"
            />
          ))}
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-bold text-slate-900">About this hotel</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
            {hotel.description || 'No description provided.'}
          </p>
          <h3 className="mt-4 text-sm font-bold text-slate-900">Amenities</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {(hotel.amenities ?? []).map((a) => (
              <span key={a} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {a}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-bold text-slate-900">Hotel policies</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Check-in</dt>
              <dd className="font-semibold">{hotel.checkInTime ?? '14:00'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Check-out</dt>
              <dd className="font-semibold">{hotel.checkOutTime ?? '11:00'}</dd>
            </div>
          </dl>
          {hotel.policyNotes && <p className="mt-3 text-sm text-slate-600">{hotel.policyNotes}</p>}
          {hotel.acceptedPayments?.length ? (
            <p className="mt-2 text-xs text-slate-500">Accepted: {hotel.acceptedPayments.join(', ')}</p>
          ) : null}
          {hotel.cancellationTiers?.length ? (
            <>
              <h3 className="mt-4 text-sm font-bold text-slate-900">Cancellation tiers</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-600">
                {hotel.cancellationTiers.map((t) => (
                  <li key={`${t.daysBefore}-${t.refundPercent}`}>
                    {t.daysBefore} days before: {t.refundPercent}% refund
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Available rooms</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <label className="text-xs font-medium text-slate-600">
            Check-in
            <input
              className={`${field} mt-1 w-full`}
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Check-out
            <input
              className={`${field} mt-1 w-full`}
              type="date"
              min={checkIn || new Date().toISOString().slice(0, 10)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-slate-600">
            Guests per room
            <input
              className={`${field} mt-1 w-full`}
              type="number"
              min="1"
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
            />
          </label>
          <button
            onClick={() => void searchRooms()}
            disabled={searching}
            className="self-end rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {searching ? 'Checking...' : 'Update rooms'}
          </button>
        </div>

        {rooms.length > 0 && (
          <>
            <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {rooms.map((room) => {
                const key = room.roomId ?? room._id ?? room.roomName;
                const c = choices[key] ?? { selected: false, adults: 1, children: 0 };
                return (
                  <div
                    key={key}
                    className={`flex flex-wrap items-center justify-between gap-4 p-4 transition ${
                      c.selected ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <div className="min-w-48 flex-1">
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-900">
                        <input
                          type="checkbox"
                          checked={c.selected}
                          onChange={(e) =>
                            setChoices((old) => ({ ...old, [key]: { ...c, selected: e.target.checked } }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        {room.roomName}
                      </label>
                      <p className="mt-1 text-xs text-slate-500">
                        {room.type} · {room.beds} bed(s) · maximum {room.maxOccupancy} guests
                      </p>
                      <p className="mt-1 text-sm font-bold text-blue-700 tabular-nums">
                        {formatMoney(room.pricePerNight ?? 0)} / night
                      </p>
                    </div>
                    {c.selected && (
                      <div className="flex gap-2">
                        <label className="text-xs text-slate-600">
                          Adults
                          <input
                            className={`${field} mt-1 block w-20`}
                            type="number"
                            min="1"
                            max={room.maxOccupancy ?? 1}
                            value={c.adults}
                            onChange={(e) =>
                              setChoices((old) => ({
                                ...old,
                                [key]: { ...c, adults: Math.max(1, Number(e.target.value)) },
                              }))
                            }
                          />
                        </label>
                        <label className="text-xs text-slate-600">
                          Children
                          <input
                            className={`${field} mt-1 block w-20`}
                            type="number"
                            min="0"
                            max={room.maxOccupancy ?? 1}
                            value={c.children}
                            onChange={(e) =>
                              setChoices((old) => ({
                                ...old,
                                [key]: { ...c, children: Math.max(0, Number(e.target.value)) },
                              }))
                            }
                          />
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-slate-600">
                {selected.length} room(s) · {nights} night(s) ·{' '}
                <strong className="text-slate-900">{formatMoney(total)}</strong>
              </p>
              <label className="flex items-start gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-1"
                />
                I have read and accept the hotel policies.
              </label>
              <button
                onClick={() => void reserve()}
                disabled={busy || !selected.length || !accepted}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? 'Reserving...' : 'Reserve & Pay →'}
              </button>
            </div>
          </>
        )}
      </section>

      <HotelReviews hotelId={id} />
    </div>
  );
}

export default function HotelDetailPage() {
  return (
    <Suspense fallback={<Loading text="Loading hotel..." />}>
      <HotelDetailContent />
    </Suspense>
  );
}
