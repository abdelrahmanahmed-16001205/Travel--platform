'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import {
  airlineOf,
  cabinRemaining,
  formatDateTime,
  formatDuration,
  formatTime,
  type Flight,
  type FlightSeatMapPreview,
} from '@/lib/flights';
import { destinationByCode } from '@/lib/destinations';
import { formatMoney } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import FavouriteButton from '@/components/FavouriteButton';
import { WholePlaneSeatMap } from '@/components/SeatMap';

export default function FlightDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [flight, setFlight] = useState<Flight | null>(null);
  const [seatPreview, setSeatPreview] = useState<FlightSeatMapPreview | null>(null);
  const [activeCabin, setActiveCabin] = useState('Economy');
  const [previewSeats, setPreviewSeats] = useState<string[]>([]);
  const [seatTargetCount, setSeatTargetCount] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params.id) return;
    Promise.all([
      api<Flight>(`/flights/${params.id}`),
      api<FlightSeatMapPreview>(`/flights/${params.id}/seat-map`).catch(() => null),
    ])
      .then(([flightData, mapData]) => {
        setFlight(flightData);
        setSeatPreview(mapData);
        const preferred =
          flightData.cabins.find((c) => c.category === 'Economy' && cabinRemaining(c) > 0) ??
          flightData.cabins.find((c) => cabinRemaining(c) > 0) ??
          flightData.cabins[0];
        if (preferred) setActiveCabin(preferred.category);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <Loading text="Loading flight details & aircraft cabin..." />;

  const originInfo = destinationByCode(flight?.departureAirport);
  const destInfo = destinationByCode(flight?.arrivalAirport);
  const airline = airlineOf(flight);

  const handleSwitchCabin = (cabin: string, initialSeat?: string) => {
    setActiveCabin(cabin);
    setPreviewSeats(initialSeat ? [initialSeat] : []);
  };

  const bookUrl = (cabin: string) => {
    const query = new URLSearchParams({ cabin });
    if (cabin === activeCabin && previewSeats.length > 0) {
      query.set('seats', previewSeats.join(','));
      query.set('passengers', String(Math.max(seatTargetCount, previewSeats.length)));
    }
    return `/flights/${flight?._id}/book?${query.toString()}`;
  };

  return (
    <main className="animate-fade-in mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/flights" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
          ← Back to flights
        </Link>
        {destInfo && (
          <Link
            href={`/hotels?city=${destInfo.cityId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
          >
            🏨 Browse hotels in {destInfo.city} →
          </Link>
        )}
      </div>

      <ErrorBox message={error} />

      {!flight ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">Flight not found.</p>
      ) : (
        <>
          {/* Boarding-Style Flight Hero */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 px-6 py-5 text-white">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-base font-extrabold tracking-wider text-sky-200 backdrop-blur-xs">
                  {airline.code ?? '✈'}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">
                    {airline.name} · {flight.flightNumber}
                  </p>
                  <h1 className="text-xl font-bold sm:text-2xl">
                    {originInfo ? `${originInfo.city} (${flight.departureAirport})` : flight.departureAirport} →{' '}
                    {destInfo ? `${destInfo.city} (${flight.arrivalAirport})` : flight.arrivalAirport}
                  </h1>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {flight.season && (
                  <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200">
                    🎉 {flight.season}
                  </span>
                )}
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                  {flight.status ?? 'Scheduled'}
                </span>
                <FavouriteButton targetType="flight" targetId={flight._id} />
              </div>
            </div>

            <div className="grid gap-6 p-6 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-3xl font-extrabold tracking-tight text-slate-900">{flight.departureAirport}</p>
                <p className="text-sm font-semibold text-slate-700">{originInfo?.city ?? ''}</p>
                <p className="mt-1 text-lg font-bold text-blue-700 tabular-nums">{formatTime(flight.departureAt, originInfo?.timeZone)}</p>
                <p className="text-xs text-slate-500">{flight.departureLocalTime ?? formatDateTime(flight.departureAt, originInfo?.timeZone)}</p>
              </div>

              <div className="flex flex-col items-center text-center">
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  {formatDuration(flight.departureAt, flight.arrivalAt)} · Non-stop
                </span>
                <div className="relative my-3 flex w-full items-center">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-blue-600 bg-white" />
                  <span className="h-0.5 flex-1 border-t-2 border-dashed border-slate-300" />
                  <span className="mx-1 text-base text-blue-600">✈</span>
                  <span className="h-0.5 flex-1 border-t-2 border-dashed border-slate-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                </div>
                <p className="text-xs text-slate-500">Full cabin seat selection available below</p>
              </div>

              <div className="sm:text-right">
                <p className="text-3xl font-extrabold tracking-tight text-slate-900">{flight.arrivalAirport}</p>
                <p className="text-sm font-semibold text-slate-700">{destInfo?.city ?? ''}</p>
                <p className="mt-1 text-lg font-bold text-blue-700 tabular-nums">{formatTime(flight.arrivalAt, destInfo?.timeZone)}</p>
                <p className="text-xs text-slate-500">{flight.arrivalLocalTime ?? formatDateTime(flight.arrivalAt, destInfo?.timeZone)}</p>
              </div>
            </div>
          </section>

          {/* Cabin Fare Cards */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Choose your cabin</h2>
                <p className="text-sm text-slate-500">Select a fare class or press seats directly on the airplane below.</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {flight.cabins.map((cabin) => {
                const remaining = cabinRemaining(cabin);
                const isSelected = cabin.category === activeCabin;
                return (
                  <article
                    key={cabin._id ?? cabin.category}
                    onClick={() => handleSwitchCabin(cabin.category)}
                    className={`cursor-pointer rounded-2xl border p-5 shadow-xs transition ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20'
                        : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{cabin.category}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          remaining < 1 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {remaining < 1 ? 'Sold out' : `${remaining} left`}
                      </span>
                    </div>
                    <p className="mt-3 text-2xl font-extrabold text-blue-700 tabular-nums">
                      {formatMoney(cabin.price)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {cabin.freeBags} checked bag(s) · {cabin.bagWeightKg} kg
                    </p>
                    <Link
                      href={bookUrl(cabin.category)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-4 block w-full rounded-xl bg-blue-600 py-2.5 text-center text-xs font-semibold text-white transition hover:bg-blue-700"
                    >
                      Book {cabin.category} →
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Interactive Whole-Airplane Seat Explorer */}
          {seatPreview && seatPreview.cabins.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    ✈ Interactive Whole-Plane Cabin Map
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">
                    Press any seat on the plane to preview & book
                  </h2>
                  <p className="text-sm text-slate-500">
                    Explore First, Business, Premium Economy, and Economy seats from nose to tail.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Seats to pick:
                    <select
                      value={seatTargetCount}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setSeatTargetCount(next);
                        setPreviewSeats((prev) => prev.slice(0, next));
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'seat' : 'seats'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => router.push(bookUrl(activeCabin))}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
                  >
                    {previewSeats.length > 0
                      ? `Book ${previewSeats.join(', ')} (${activeCabin}) →`
                      : `Book ${activeCabin} →`}
                  </button>
                </div>
              </div>

              <WholePlaneSeatMap
                cabins={seatPreview.cabins}
                activeCabin={activeCabin}
                selected={previewSeats}
                max={seatTargetCount}
                onChange={setPreviewSeats}
                onSwitchCabin={handleSwitchCabin}
                flightNumber={flight.flightNumber}
                routeLabel={`${flight.departureAirport} → ${flight.arrivalAirport}`}
              />
            </section>
          )}
        </>
      )}
    </main>
  );
}
