'use client';

import Link from 'next/link';
import WorldExplorerMap from '@/components/WorldExplorerMap';
import { DESTINATIONS, defaultTravelDate } from '@/lib/destinations';

export default function ExplorePage() {
  const tomorrow = defaultTravelDate(1);

  return (
    <div className="animate-fade-in space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Interactive Atlas</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Explore Destinations Around the World
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Click any country on the map to inspect local culture, insider tips, live hotel availability, and direct flights on any date.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/flights"
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            Search all flights →
          </Link>
          <Link
            href="/hotels"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Browse hotels
          </Link>
        </div>
      </header>

      <WorldExplorerMap />

      {/* All Countries Directory */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">All 16 Global Airport Hubs</h2>
          <p className="text-sm text-slate-500">Jump directly into flights or stays for any destination.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DESTINATIONS.map((d) => {
            const origin = d.code === 'CAI' ? 'DXB' : 'CAI';
            return (
              <div
                key={d.code}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xl">{d.flag}</span>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                      {d.code}
                    </span>
                  </div>
                  <h3 className="mt-2 font-bold text-slate-900">{d.city}</h3>
                  <p className="text-xs font-medium text-slate-500">{d.country}</p>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600">{d.tagline}</p>
                </div>

                <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`/flights?from=${origin}&to=${d.code}&date=${tomorrow}`}
                    className="flex-1 rounded-lg bg-blue-50 py-1.5 text-center text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    Flights
                  </Link>
                  <Link
                    href={`/hotels?country=${d.countryCode}&city=${d.cityId}`}
                    className="flex-1 rounded-lg bg-slate-100 py-1.5 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
                  >
                    Hotels
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
