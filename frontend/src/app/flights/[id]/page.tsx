
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import FavouriteButton from '@/components/FavouriteButton';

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
  departureLocalTime?: string;
  arrivalLocalTime?: string;
  status: string;
  airlineId?: { name: string; code: string; logoUrl?: string };
  cabins: Cabin[];
};

export default function FlightDetailsPage() {
  const params = useParams<{ id: string }>();
  const [flight, setFlight] = useState<Flight | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params.id) return;
    api<Flight>(`/flights/${params.id}`)
      .then(setFlight)
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <Loading text="Loading flight details..." />;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <Link href="/flights" className="text-sm font-semibold text-blue-600">
        ← Back to flights
      </Link>

      <ErrorBox message={error} />

      {!flight ? (
        <p className="rounded-xl border bg-white p-8">Flight not found.</p>
      ) : (
        <>
          <section className="rounded-2xl border bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase text-blue-600">
                  Flight details
                </p>
                <h1 className="mt-2 text-3xl font-bold">
                  {flight.airlineId?.name ?? 'Airline'}
                </h1>
                <p className="mt-1 text-slate-500">
                  {flight.airlineId?.code} · {flight.flightNumber}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">
                  {flight.status}
                </span>
                <FavouriteButton targetType="flight" targetId={flight._id} />
              </div>
            </div>

            <div className="my-8 grid gap-6 sm:grid-cols-3 sm:items-center">
              <div>
                <p className="text-3xl font-bold">{flight.departureAirport}</p>
                <p className="mt-2 text-sm text-slate-500">
                  {flight.departureLocalTime ??
                    new Date(flight.departureAt).toLocaleString()}
                </p>
              </div>
              <div className="text-center">
                <p className="text-sm text-slate-500">Flight route</p>
                <div className="my-3 h-px bg-slate-300" />
                <p className="text-xs text-slate-500">Departure → Arrival</p>
              </div>
              <div className="sm:text-right">
                <p className="text-3xl font-bold">{flight.arrivalAirport}</p>
                <p className="mt-2 text-sm text-slate-500">
                  {flight.arrivalLocalTime ??
                    new Date(flight.arrivalAt).toLocaleString()}
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-bold">Available cabins</h2>

            {flight.cabins.map((cabin) => {
              const remaining = cabin.seatsRemaining ??
                cabin.seats - cabin.bookedSeats - cabin.heldSeats;

              return (
                <article key={cabin._id ?? cabin.category}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5 shadow-sm">
                  <div>
                    <h3 className="text-lg font-bold">{cabin.category}</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      {cabin.freeBags} free bag(s) · {cabin.bagWeightKg} kg each
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {remaining} seat(s) remaining
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-bold text-blue-700">
                      {cabin.price.toLocaleString()}
                    </p>
                    <Link href={`/flights/${flight._id}/book?cabin=${encodeURIComponent(cabin.category)}`}
                      className="mt-2 inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
                      Continue to booking
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
