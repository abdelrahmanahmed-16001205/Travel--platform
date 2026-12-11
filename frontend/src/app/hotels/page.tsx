'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { PLATFORM_CURRENCY } from '@/lib/constants';
import { DESTINATIONS, defaultTravelDate } from '@/lib/destinations';
import { cityName, formatMoney } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import FavouriteButton from '@/components/FavouriteButton';

type Hotel = {
  _id: string;
  name: string;
  city: string;
  country: string;
  photos?: string[];
  stars?: number;
  averageRating?: number;
  ratingCount?: number;
  cheapestRoomPrice?: number;
  amenities?: string[];
};

type Result = { items: Hotel[]; page: number; pageSize: number; total: number };
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';

const UNIQUE_COUNTRIES = Array.from(
  new Map(DESTINATIONS.map((d) => [d.countryCode, { code: d.countryCode, name: d.country, flag: d.flag }])).values(),
);

function HotelsContent() {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState({
    city: searchParams.get('city') ?? '',
    country: searchParams.get('country') ?? '',
    checkIn: searchParams.get('checkIn') ?? '',
    checkOut: searchParams.get('checkOut') ?? '',
    guests: searchParams.get('guests') ?? '1',
    rooms: searchParams.get('rooms') ?? '1',
    minPrice: searchParams.get('minPrice') ?? '',
    maxPrice: searchParams.get('maxPrice') ?? '',
    minRating: searchParams.get('minRating') ?? '',
    sort: searchParams.get('sort') ?? '',
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Result>({ items: [], page: 1, pageSize: 10, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(
    async (targetPage = page, nextFilters = filters) => {
      setLoading(true);
      setError('');
      try {
        if ((nextFilters.checkIn || nextFilters.checkOut) && (!nextFilters.checkIn || !nextFilters.checkOut)) {
          throw new Error('Choose both check-in and check-out dates.');
        }
        if (nextFilters.checkIn && nextFilters.checkOut && nextFilters.checkOut <= nextFilters.checkIn) {
          throw new Error('Check-out must be after check-in.');
        }
        const query = new URLSearchParams({
          guests: nextFilters.guests,
          rooms: nextFilters.rooms,
          page: String(targetPage),
          limit: '10',
        });
        Object.entries(nextFilters).forEach(([key, value]) => {
          if (value) query.set(key, value);
        });
        setData(await api<Result>(`/hotels/search?${query.toString()}`));
      } catch (e: unknown) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    },
    [filters, page],
  );

  useEffect(() => {
    void Promise.resolve().then(() => load(1, filters));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateAndRun = (patch: Partial<typeof filters>, instant = false) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    if (instant) {
      setPage(1);
      void load(1, next);
    }
  };

  const pages = Math.max(1, Math.ceil(data.total / (data.pageSize || 10)));

  const hotelDetailHref = (hotelId: string) => {
    const q = new URLSearchParams();
    if (filters.checkIn) q.set('checkIn', filters.checkIn);
    if (filters.checkOut) q.set('checkOut', filters.checkOut);
    if (filters.guests) q.set('guests', filters.guests);
    const qs = q.toString();
    return `/hotels/${hotelId}${qs ? `?${qs}` : ''}`;
  };

  return (
    <div className="animate-fade-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Curated Global Stays</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">Hotels & Resorts</h1>
          <p className="mt-1 text-sm text-slate-500">Compare rooms, nightly rates, amenities, and verified guest reviews across 15 countries.</p>
        </div>
        <Link
          href="/explore"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
        >
          🌍 Browse on World Map
        </Link>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void load(1, filters);
        }}
        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Destination City
            <select
              className={`${field} mt-1`}
              value={filters.city}
              onChange={(e) => updateAndRun({ city: e.target.value, country: '' }, true)}
            >
              <option value="">All cities</option>
              {DESTINATIONS.map((c) => (
                <option key={c.code} value={c.cityId}>
                  {c.flag} {c.city} ({c.country})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Country
            <select
              className={`${field} mt-1`}
              value={filters.country}
              onChange={(e) => updateAndRun({ country: e.target.value, city: '' }, true)}
            >
              <option value="">All countries</option>
              {UNIQUE_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Check-in
            <input
              className={`${field} mt-1`}
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={filters.checkIn}
              onChange={(e) => updateAndRun({ checkIn: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Check-out
            <input
              className={`${field} mt-1`}
              type="date"
              min={filters.checkIn || new Date().toISOString().slice(0, 10)}
              value={filters.checkOut}
              onChange={(e) => updateAndRun({ checkOut: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Sort by
            <select
              className={`${field} mt-1`}
              value={filters.sort}
              onChange={(e) => updateAndRun({ sort: e.target.value }, true)}
            >
              <option value="">Recommended</option>
              <option value="price">Lowest price</option>
              <option value="rating">Highest rating</option>
            </select>
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Guests
            <input
              className={`${field} mt-1`}
              type="number"
              min="1"
              value={filters.guests}
              onChange={(e) => updateAndRun({ guests: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rooms
            <input
              className={`${field} mt-1`}
              type="number"
              min="1"
              value={filters.rooms}
              onChange={(e) => updateAndRun({ rooms: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Min price / night
            <input
              className={`${field} mt-1`}
              type="number"
              min="0"
              placeholder={`${PLATFORM_CURRENCY} 0`}
              value={filters.minPrice}
              onChange={(e) => updateAndRun({ minPrice: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Max price / night
            <input
              className={`${field} mt-1`}
              type="number"
              min="0"
              placeholder="Any"
              value={filters.maxPrice}
              onChange={(e) => updateAndRun({ maxPrice: e.target.value })}
            />
          </label>

          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Minimum rating
            <select
              className={`${field} mt-1`}
              value={filters.minRating}
              onChange={(e) => updateAndRun({ minRating: e.target.value }, true)}
            >
              <option value="">Any rating</option>
              {[3, 4, 4.5].map((n) => (
                <option key={n} value={n}>{n}+ stars</option>
              ))}
            </select>
          </label>
        </div>

        {/* 1-Click Quick Filters */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => updateAndRun({ maxPrice: '', minRating: '', sort: '' }, true)}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={() => updateAndRun({ maxPrice: '10000', sort: 'price' }, true)}
              className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              💸 Under EGP 10,000/nt
            </button>
            <button
              type="button"
              onClick={() => updateAndRun({ minRating: '4.5', sort: 'rating' }, true)}
              className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              ⭐ Top Rated (4.5+)
            </button>
            <button
              type="button"
              onClick={() =>
                updateAndRun({ checkIn: defaultTravelDate(1), checkOut: defaultTravelDate(4) }, true)
              }
              className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              📅 Next Weekend Dates
            </button>
          </div>

          <button className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700">
            Search hotels →
          </button>
        </div>
      </form>

      <ErrorBox message={error} />

      {loading ? (
        <Loading text="Searching hotels..." />
      ) : data.items.length === 0 ? (
        <EmptyState text="No hotels match these search filters." />
      ) : (
        <>
          <p className="text-sm font-medium text-slate-500">
            {data.total} hotel{data.total === 1 ? '' : 's'} found
          </p>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((hotel) => (
              <li
                key={hotel._id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <div className="relative h-48 overflow-hidden bg-slate-100">
                  <img
                    src={hotel.photos?.[0] ? assetUrl(hotel.photos[0]) : '/hotel-photos/palace-pool.svg'}
                    alt={hotel.name}
                    onError={(e) => {
                      e.currentTarget.src = '/hotel-photos/palace-pool.svg';
                    }}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-slate-900/75 px-2.5 py-1 text-xs font-bold text-amber-300 backdrop-blur-xs">
                    {'★'.repeat(Math.max(1, Math.min(5, hotel.stars ?? 4)))}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-3 p-5">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900">{hotel.name}</h2>
                      <FavouriteButton targetType="hotel" targetId={hotel._id} />
                    </div>
                    <p className="text-xs font-medium text-slate-500">
                      {cityName(hotel.city)}{hotel.country ? `, ${hotel.country}` : ''} ·{' '}
                      <span className="font-semibold text-amber-600">
                        {hotel.averageRating ? `${hotel.averageRating.toFixed(1)}/5` : 'New'}
                      </span>{' '}
                      ({hotel.ratingCount ?? 0} reviews)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(hotel.amenities ?? []).slice(0, 4).map((a) => (
                        <span key={a} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
                    <div>
                      <p className="text-[11px] text-slate-400">Starting from</p>
                      <p className="text-base font-extrabold text-blue-700 tabular-nums">
                        {hotel.cheapestRoomPrice !== undefined
                          ? `${formatMoney(hotel.cheapestRoomPrice)} / nt`
                          : 'Check dates'}
                      </p>
                    </div>
                    <Link
                      href={hotelDetailHref(hotel._id)}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      View & Book →
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {pages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button
                disabled={page <= 1}
                onClick={() => {
                  const p = page - 1;
                  setPage(p);
                  void load(p, filters);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {page} of {pages}
              </span>
              <button
                disabled={page >= pages}
                onClick={() => {
                  const p = page + 1;
                  setPage(p);
                  void load(p, filters);
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function HotelsPage() {
  return (
    <Suspense fallback={<Loading text="Loading hotels..." />}>
      <HotelsContent />
    </Suspense>
  );
}
