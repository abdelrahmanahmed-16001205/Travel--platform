'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { countryName, formatDate, ownerName, type Itinerary } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';

type PublicResponse = {
  items: Itinerary[];
  page: number;
  pageSize: number;
  total: number;
};

function PublicSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const country = searchParams.get('country') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [data, setData] = useState<PublicResponse>({ items: [], page: 1, pageSize: 10, total: 0 });
  const [countries, setCountries] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<string[]>('/reference-data/countries')
      .then((res) => {
        if (active) setCountries(res);
      })
      .catch(() => {
        // The country filter is optional; the search still works without it.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      setLoading(true);
      setError('');
      const query = new URLSearchParams();
      if (search) query.set('search', search);
      if (country) query.set('country', country);
      query.set('page', String(page));
      try {
        const res = await api<PublicResponse>(`/itineraries/public?${query.toString()}`);
        if (active) setData(res);
      } catch (err: unknown) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [search, country, page]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextSearch = String(form.get('search') ?? '').trim();
    const nextCountry = String(form.get('country') ?? '');
    const query = new URLSearchParams();
    if (nextSearch) query.set('search', nextSearch);
    if (nextCountry) query.set('country', nextCountry);
    query.set('page', '1');
    router.push(`/itineraries/public?${query.toString()}`);
  };

  const goToPage = (nextPage: number) => {
    const query = new URLSearchParams();
    if (search) query.set('search', search);
    if (country) query.set('country', country);
    query.set('page', String(nextPage));
    router.push(`/itineraries/public?${query.toString()}`);
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Community trips</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Discover public itineraries</h1>
          <p className="text-sm text-slate-500">Search real trips, then clone one to make it your own.</p>
        </div>
        <Link
          href="/itineraries"
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          My itineraries
        </Link>
      </div>

      <form
        onSubmit={submit}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1.6fr_1fr_auto]"
      >
        <input
          key={`search-${search}`}
          name="search"
          defaultValue={search}
          placeholder="Search by title, country or city"
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        <select
          key={`country-${country}`}
          name="country"
          defaultValue={country}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        >
          <option value="">All countries</option>
          {countries.map((code) => (
            <option key={code} value={code}>
              {countryName(code)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Search
        </button>
      </form>

      <div className="mt-4">
        <ErrorBox message={error} />
      </div>

      {loading ? (
        <Loading text="Searching itineraries..." />
      ) : data.items.length === 0 ? (
        <div className="mt-4">
          <EmptyState text="No public itineraries match your search." />
        </div>
      ) : (
        <>
          <p className="mt-4 text-sm text-slate-500">
            {data.total} public itinerary{data.total === 1 ? '' : 's'} found.
          </p>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((item) => (
              <li
                key={item._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    By {ownerName(item.ownerId ?? null)} - starts {formatDate(item.startDate)}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    {(item.countries ?? []).map((code) => countryName(code)).join(', ') || 'No countries selected'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.days?.length ?? 0} day{(item.days?.length ?? 0) === 1 ? '' : 's'}
                  </p>
                </div>
                <Link
                  href={`/itineraries/${item._id}`}
                  className="rounded-xl bg-blue-50 px-4 py-2 text-center text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  View itinerary
                </Link>
              </li>
            ))}
          </ul>

          {data.total > data.pageSize && (
            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToPage(Math.max(1, page - 1))}
                disabled={page <= 1}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-xs font-medium text-slate-500">
                Page {data.page} of {Math.max(1, Math.ceil(data.total / data.pageSize))}
              </span>
              <button
                type="button"
                onClick={() => goToPage(page + 1)}
                disabled={page >= Math.ceil(data.total / data.pageSize)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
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

export default function PublicItinerariesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PublicSearchContent />
    </Suspense>
  );
}
