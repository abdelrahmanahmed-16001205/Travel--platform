'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cityName, formatMoney, type HotelSuggestion } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import FavouriteButton from '@/components/FavouriteButton';

type HotelResult = HotelSuggestion & { cheapestRoomPrice?: number };

type SearchResponse = {
  items: HotelResult[];
  page: number;
  pageSize: number;
  total: number;
};

export default function HotelsPage() {
  const [city, setCity] = useState('');
  const [data, setData] = useState<SearchResponse>({ items: [], page: 1, pageSize: 50, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (cityFilter: string) => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ limit: '50' });
      if (cityFilter.trim()) query.set('city', cityFilter.trim());
      const res = await api<SearchResponse>(`/hotels/search?${query.toString()}`);
      setData(res);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => load(''));
  }, []);

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Where to stay</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Hotels</h1>
        <p className="text-sm text-slate-500">Browse stays and read verified guest reviews.</p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void load(city);
        }}
        className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row"
      >
        <input
          value={city}
          onChange={(event) => setCity(event.target.value)}
          placeholder="Filter by city id, for example cairo"
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Search hotels
        </button>
      </form>

      <div className="mt-4">
        <ErrorBox message={error} />
      </div>

      {loading ? (
        <Loading text="Loading hotels..." />
      ) : data.items.length === 0 ? (
        <div className="mt-4">
          <EmptyState text="No hotels match this search." />
        </div>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((hotel) => (
            <li
              key={hotel._id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              {hotel.photos?.[0] ? (
                <img src={assetUrl(hotel.photos[0])} alt={hotel.name} className="h-40 w-full object-cover" />
              ) : (
                <div className="flex h-40 w-full items-center justify-center bg-slate-100 text-sm text-slate-400">
                  No photo
                </div>
              )}
              <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{hotel.name}</h2>
                    <FavouriteButton targetType="hotel" targetId={hotel._id} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {cityName(hotel.city ?? '')}
                    {hotel.country ? `, ${hotel.country}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-amber-600">
                    {hotel.stars ?? 0} star{(hotel.stars ?? 0) === 1 ? '' : 's'}
                    {hotel.averageRating ? ` - ${hotel.averageRating.toFixed(1)} guest rating` : ''}
                  </p>
                  {hotel.cheapestRoomPrice !== undefined && (
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      From {formatMoney(hotel.cheapestRoomPrice, 'USD')} per night
                    </p>
                  )}
                </div>
                <Link
                  href={`/hotels/${hotel._id}`}
                  className="rounded-xl bg-blue-50 px-4 py-2 text-center text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  View hotel & reviews
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
