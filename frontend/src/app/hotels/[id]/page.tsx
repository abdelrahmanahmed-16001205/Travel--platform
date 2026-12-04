'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cityName, formatMoney, type HotelSuggestion } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import FavouriteButton from '@/components/FavouriteButton';
import HotelReviews from '@/components/HotelReviews';

type Room = {
  _id?: string;
  roomName: string;
  type?: string;
  beds?: number;
  maxOccupancy?: number;
  pricePerNight?: number;
  active?: boolean;
};

type Hotel = HotelSuggestion & {
  address?: string;
  description?: string;
  amenities?: string[];
  checkInTime?: string;
  checkOutTime?: string;
  rooms?: Room[];
  ratingCount?: number;
};

export default function HotelDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<Hotel | null>(`/hotels/${id}`)
      .then((res) => {
        if (active) setHotel(res);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <Loading text="Loading hotel..." />;

  if (!hotel) {
    return (
      <div className="space-y-4">
        <ErrorBox message={error || 'This hotel is not available.'} />
        <Link href="/hotels" className="text-sm font-semibold text-blue-600 hover:text-blue-800">
          Back to hotels
        </Link>
      </div>
    );
  }

  const photos = hotel.photos ?? [];
  const rooms = (hotel.rooms ?? []).filter((room) => room.active !== false);

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Hotel</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{hotel.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {hotel.address ? `${hotel.address}, ` : ''}
            {cityName(hotel.city ?? '')}
            {hotel.country ? `, ${hotel.country}` : ''}
          </p>
          <p className="mt-1 text-sm text-amber-600">
            {hotel.stars ?? 0} star{(hotel.stars ?? 0) === 1 ? '' : 's'}
            {hotel.averageRating ? ` - ${hotel.averageRating.toFixed(1)} guest rating` : ''}
          </p>
        </div>
        <FavouriteButton targetType="hotel" targetId={id} />
      </div>

      <ErrorBox message={error} />

      {photos.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-3">
          <img
            src={assetUrl(photos[0])}
            alt={hotel.name}
            className="h-64 w-full rounded-2xl border border-slate-200 object-cover sm:col-span-2"
          />
          <div className="grid gap-2">
            {photos.slice(1, 3).map((photo, index) => (
              <img
                key={`${photo}-${index}`}
                src={assetUrl(photo)}
                alt={`${hotel.name} ${index + 2}`}
                className="h-31 w-full rounded-2xl border border-slate-200 object-cover"
              />
            ))}
          </div>
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">About this hotel</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-600">
            {hotel.description || 'No description has been provided yet.'}
          </p>
          {(hotel.amenities ?? []).length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold text-slate-800">Amenities</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {(hotel.amenities ?? []).map((amenity) => (
                  <span key={amenity} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
                    {amenity}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Good to know</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Check-in</dt>
              <dd className="font-medium text-slate-800">{hotel.checkInTime ?? '14:00'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Check-out</dt>
              <dd className="font-medium text-slate-800">{hotel.checkOutTime ?? '11:00'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Guest rating</dt>
              <dd className="font-medium text-slate-800">
                {hotel.averageRating ? `${hotel.averageRating.toFixed(1)} / 5` : 'No rating yet'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Rooms</h2>
        {rooms.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No rooms are currently available.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rooms.map((room, index) => (
              <li key={room._id ?? `${room.roomName}-${index}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{room.roomName}</p>
                  <p className="text-xs text-slate-500">
                    {room.type ? `${room.type} - ` : ''}
                    {room.beds ?? 0} bed{(room.beds ?? 0) === 1 ? '' : 's'} - sleeps {room.maxOccupancy ?? 1}
                  </p>
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {room.pricePerNight !== undefined ? `${formatMoney(room.pricePerNight, 'USD')} / night` : 'Price on request'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <HotelReviews hotelId={id} />
    </div>
  );
}
