
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, errorMessage } from '@/lib/api';
import FavouriteButton from '@/components/FavouriteButton';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';

type Airport = {
  code: string;
  name: string;
};

type Cabin = {
  _id?: string;
  category: string;
  seats: number;
  bookedSeats: number;
  heldSeats: number;
  seatsRemaining?: number;
  price: number;
  freeBags: number;
  bagWeightKg: number;
};

type Flight = {
  _id: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  cabins: Cabin[];
  airlineId?: { name: string; code: string; logoUrl?: string };
};

type SearchResponse = {
  items: Flight[];
  page: number;
  pageSize: number;
  total: number;
};

const input = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm';

function dateTime(value: string) {
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function duration(a: string, b: string) {
  const mins = Math.max(0, Math.round(
    (new Date(b).getTime() - new Date(a).getTime()) / 60000
  ));
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export default function FlightsPage() {
  const [airports, setAirports] = useState<Airport[]>([]);
  const [from, setFrom] = useState('CAI');
  const [to, setTo] = useState('DXB');
  const [date, setDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [tripType, setTripType] = useState('one-way');
  const [passengers, setPassengers] = useState(1);
  const [cabin, setCabin] = useState('Economy');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('price');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Airport[] | { items: Airport[] }>('/airports')
      .then((data) => setAirports(Array.isArray(data) ? data : data.items ?? []))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  async function search(nextPage = 1) {
    setError('');

    if (!date || from === to ||
      (tripType === 'round-trip' && (!returnDate || returnDate < date))) {
      setError('Please check your airports and travel dates.');
      return;
    }

    setLoading(true);
    const params = new URLSearchParams({
      departureAirport: from,
      arrivalAirport: to,
      date,
      passengers: String(passengers),
      tripType,
      cabin,
      sort,
      page: String(nextPage),
      limit: '10',
    });

    if (tripType === 'round-trip') params.set('returnDate', returnDate);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);

    try {
      const data = await api<SearchResponse>(`/flights/search?${params}`);
      setResults(data);
      setPage(nextPage);
    } catch (e) {
      setError(errorMessage(e));
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  const pages = results
    ? Math.max(1, Math.ceil(results.total / results.pageSize))
    : 1;

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">
          Explore the world
        </p>
        <h1 className="mt-2 text-3xl font-bold">Find your next flight</h1>
        <p className="mt-2 text-slate-500">
          Compare flights and find the right journey.
        </p>
      </header>

      <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <div className="mb-5 flex gap-2">
          {['one-way', 'round-trip'].map((type) => (
            <button
              key={type}
              onClick={() => setTripType(type)}
              className={`rounded-xl px-5 py-2 text-sm font-semibold ${
                tripType === type ? 'bg-blue-600 text-white' : 'border'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">
            From
            <select className={input} value={from} onChange={(e) => setFrom(e.target.value)}>
              {airports.map((a) => <option key={a.code} value={a.code}>{a.name} ({a.code})</option>)}
            </select>
          </label>

          <label className="text-sm font-medium">
            To
            <select className={input} value={to} onChange={(e) => setTo(e.target.value)}>
              {airports.map((a) => <option key={a.code} value={a.code}>{a.name} ({a.code})</option>)}
            </select>
          </label>

          <label className="text-sm font-medium">
            Departure
            <input className={input} type="date" value={date}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)} />
          </label>

          {tripType === 'round-trip' && (
            <label className="text-sm font-medium">
              Return
              <input className={input} type="date" value={returnDate}
                min={date || new Date().toISOString().slice(0, 10)}
                onChange={(e) => setReturnDate(e.target.value)} />
            </label>
          )}

          <label className="text-sm font-medium">
            Passengers
            <input className={input} type="number" min="1" max="9"
              value={passengers}
              onChange={(e) => setPassengers(Math.max(1, Math.min(9, Number(e.target.value))))} />
          </label>

          <label className="text-sm font-medium">
            Cabin
            <select className={input} value={cabin} onChange={(e) => setCabin(e.target.value)}>
              {['Economy', 'Premium Economy', 'Business', 'First'].map((c) =>
                <option key={c}>{c}</option>
              )}
            </select>
          </label>
        </div>

        <button onClick={() => void search(1)} disabled={loading}
          className="mt-6 rounded-xl bg-blue-600 px-7 py-3 font-semibold text-white disabled:opacity-50">
          {loading ? 'Searching...' : 'Search flights'}
        </button>
      </section>

      <ErrorBox message={error} />

      {loading && <Loading text="Searching available flights..." />}

      {results && !loading && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Flight results</h2>
              <p className="text-sm text-slate-500">{results.total} flight(s) found</p>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">Minimum price
                <input className={input} type="number" min="0" value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)} />
              </label>
              <label className="text-xs">Maximum price
                <input className={input} type="number" min="0" value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)} />
              </label>
              <label className="text-xs">Sort by
                <select className={input} value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="price">Lowest price</option>
                  <option value="departure">Departure</option>
                  <option value="duration">Duration</option>
                </select>
              </label>
              <button onClick={() => void search(1)}
                className="rounded-xl border px-4 py-2 text-sm">Apply</button>
            </div>
          </div>

          {results.items.length === 0 ? (
            <p className="rounded-xl border bg-white p-8 text-center text-slate-500">
              No flights found. Try different airports or dates.
            </p>
          ) : results.items.map((flight) => {
            const cheapest = [...flight.cabins].sort((a, b) => a.price - b.price)[0];

            return (
              <article key={flight._id} className="rounded-2xl border bg-white p-5 shadow-sm">
                <div className="flex flex-wrap justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold">{flight.airlineId?.name ?? 'Airline'}</h3>
                    <p className="text-sm text-slate-500">
                      {flight.airlineId?.code} · {flight.flightNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Starting from</p>
                    <p className="text-2xl font-bold text-blue-700">
                      {cheapest?.price.toLocaleString() ?? '—'}
                    </p>
                    <p className="text-xs text-slate-500">{cheapest?.category}</p>
                  </div>
                </div>

                <div className="my-5 grid gap-4 sm:grid-cols-3 sm:items-center">
                  <div>
                    <p className="text-2xl font-bold">{flight.departureAirport}</p>
                    <p className="text-sm text-slate-500">{dateTime(flight.departureAt)}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-slate-500">
                      {duration(flight.departureAt, flight.arrivalAt)}
                    </p>
                    <div className="my-2 h-px bg-slate-300" />
                    <p className="text-xs text-slate-500">Direct flight</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-2xl font-bold">{flight.arrivalAirport}</p>
                    <p className="text-sm text-slate-500">{dateTime(flight.arrivalAt)}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <div className="flex flex-wrap gap-2">
                    {flight.cabins.map((c) => (
                      <span key={c._id ?? c.category}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-xs">
                        {c.category}: {c.price.toLocaleString()} ·{' '}
                        {c.seatsRemaining ?? c.seats - c.bookedSeats - c.heldSeats} seats left
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <FavouriteButton targetType="flight" targetId={flight._id} />
                    <Link href={`/flights/${flight._id}`}
                      className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">
                      View details
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}

          {pages > 1 && (
            <div className="flex items-center justify-center gap-4">
              <button disabled={page <= 1} onClick={() => void search(page - 1)}
                className="rounded-xl border px-4 py-2 disabled:opacity-40">Previous</button>
              <span>Page {page} of {pages}</span>
              <button disabled={page >= pages} onClick={() => void search(page + 1)}
                className="rounded-xl border px-4 py-2 disabled:opacity-40">Next</button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
