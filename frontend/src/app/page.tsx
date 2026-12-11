'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import AirportSelect from '@/components/AirportSelect';
import WorldExplorerMap from '@/components/WorldExplorerMap';
import { DESTINATIONS, defaultTravelDate } from '@/lib/destinations';

type Tab = 'flights' | 'hotels' | 'itineraries';

const TRENDING_ROUTES = [
  { from: 'CAI', to: 'DXB', label: 'Cairo → Dubai', time: '3h 35m', badge: 'Daily Non-Stop' },
  { from: 'LHR', to: 'JFK', label: 'London → New York', time: '7h 45m', badge: 'Transatlantic' },
  { from: 'CDG', to: 'HND', label: 'Paris → Tokyo', time: '12h 15m', badge: 'Flagship A350' },
  { from: 'DXB', to: 'SIN', label: 'Dubai → Singapore', time: '7h 20m', badge: 'Evening & Morning' },
];

const FAQS = [
  {
    q: 'Are flights available on any date between any two airports?',
    a: 'Yes! Every airport pair in our global network has multiple daily departures across Morning, Afternoon, Evening, and Night timings on every date.',
  },
  {
    q: 'Can I choose my exact seat on the airplane before paying?',
    a: 'Yes! View the full aircraft cabin map from nose to tail (First, Business, Premium Economy, and Economy), inspect seat legroom and window/aisle positions, and press seats directly onto the plane.',
  },
  {
    q: 'How do flight and hotel holds work?',
    a: 'When you reserve a flight or hotel room, your booking is held temporarily while you review provider policies and complete payment via Stripe.',
  },
  {
    q: 'Can I build and share trip itineraries?',
    a: 'Yes! Create day-by-day itineraries with activities, budgets, and transport costs, attach your booked flights and hotels, and export a PDF or publish for the community.',
  },
];

export default function Home() {
  const { user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('flights');
  const [from, setFrom] = useState('CAI');
  const [to, setTo] = useState('DXB');
  const [date, setDate] = useState(() => defaultTravelDate(1));
  const [returnDate, setReturnDate] = useState(() => defaultTravelDate(5));
  const [tripType, setTripType] = useState<'one-way' | 'round-trip'>('one-way');
  const [passengers, setPassengers] = useState(1);
  const [cabin, setCabin] = useState('Economy');

  const [hotelCity, setHotelCity] = useState('dubai');
  const [checkIn, setCheckIn] = useState(() => defaultTravelDate(1));
  const [checkOut, setCheckOut] = useState(() => defaultTravelDate(4));
  const [guests, setGuests] = useState(2);

  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'flights') {
      const params = new URLSearchParams();
      if (from.trim()) params.set('from', from.trim().toUpperCase());
      if (to.trim()) params.set('to', to.trim().toUpperCase());
      if (date) params.set('date', date);
      params.set('tripType', tripType);
      if (tripType === 'round-trip' && returnDate) params.set('returnDate', returnDate);
      params.set('passengers', String(passengers));
      params.set('cabin', cabin);
      router.push(`/flights?${params.toString()}`);
    } else if (tab === 'hotels') {
      const params = new URLSearchParams();
      if (hotelCity) params.set('city', hotelCity);
      if (checkIn) params.set('checkIn', checkIn);
      if (checkOut) params.set('checkOut', checkOut);
      params.set('guests', String(guests));
      router.push(`/hotels?${params.toString()}`);
    } else {
      const params = new URLSearchParams();
      if (query.trim()) params.set('search', query.trim());
      router.push(`/itineraries/public${params.toString() ? `?${params}` : ''}`);
    }
  };

  const swapRoutes = () => {
    setFrom(to);
    setTo(from);
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
      <div className="flex flex-col gap-12">
      {/* Hero Section */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-sky-800 p-5 text-white shadow-xl sm:p-8 lg:p-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />

        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <svg className="absolute inset-y-0 right-0 h-full w-full opacity-75 sm:w-[68%] sm:opacity-90" viewBox="0 0 720 460" preserveAspectRatio="xMidYMid slice">
            <defs>
              <radialGradient id="heroSun">
                <stop stopColor="#e0f2fe" stopOpacity=".78" />
                <stop offset="1" stopColor="#7dd3fc" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="heroHorizon" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#38bdf8" stopOpacity=".1" />
                <stop offset="1" stopColor="#020617" stopOpacity=".62" />
              </linearGradient>
            </defs>
            <circle cx="532" cy="106" r="112" fill="url(#heroSun)" />
            <circle cx="532" cy="106" r="43" fill="#bae6fd" fillOpacity=".32" />
            <path d="M0 286c130-36 180 20 304-8s204-41 416-6v188H0z" fill="#0c4a6e" fillOpacity=".66" />
            <path d="M0 326c150-31 242 17 372-20s198-10 348 13v141H0z" fill="#082f49" fillOpacity=".88" />
            <path d="M70 141c100-95 259-95 370-25s160 60 210-30" fill="none" stroke="#bae6fd" strokeDasharray="5 9" strokeOpacity=".82" strokeWidth="2" />
            <circle cx="70" cy="141" r="5" fill="#fff" />
            <circle cx="650" cy="86" r="5" fill="#fff" />
            <g transform="translate(375 82) rotate(-12)">
              <path d="m0 15 44-15-9 13 21 6-1 4-24-1-7 12-5 1 2-12L0 20z" fill="#fff" />
            </g>
            <path d="M0 0h720v460H0z" fill="url(#heroHorizon)" />
          </svg>
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-blue-950/90 to-blue-950/10 sm:via-blue-950/75 sm:to-transparent" />
        </div>

        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-100/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-sky-100 backdrop-blur-sm">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_#67e8f9]" />
            {user ? `Welcome back, ${user.name || user.email}` : 'Travel, made personal'}
          </span>
          <h1 className="mt-5 max-w-xl text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
            Your next journey
            <br />
            starts <span className="text-sky-300">somewhere.</span>
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-6 text-sky-100/90 sm:text-base sm:leading-7">
            Compare flights, choose your seat, and find a stay—all in one place.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="#trip-search"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-sky-900 shadow-lg shadow-slate-950/15 transition hover:-translate-y-0.5 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Search flights <span aria-hidden="true">→</span>
            </a>
            <Link
              href="/explore"
              className="inline-flex items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Explore destinations
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-sky-100/90">
            <span><strong className="text-white">15</strong> countries</span>
            <span><strong className="text-white">1–4</strong> departures per day</span>
            <span><strong className="text-white">Interactive</strong> seat maps</span>
          </div>
        </div>

        {/* Supercharged Multi-Tab Search Widget */}
        <div id="trip-search" className="relative z-10 mt-8 scroll-mt-24 rounded-2xl bg-white p-4 text-slate-900 shadow-xl sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'flights', label: '✈ Flights' },
                { id: 'hotels', label: '🏨 Hotels' },
                { id: 'itineraries', label: '🗺 Itineraries' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    tab === item.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'flights' && (
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                {(['one-way', 'round-trip'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTripType(t)}
                    className={`rounded-lg px-3 py-1.5 capitalize transition ${
                      tripType === t ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="space-y-3">
            {tab === 'flights' && (
              <>
                <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_0.9fr_0.9fr] md:items-end">
                  <AirportSelect label="From" value={from} onChange={setFrom} />

                  <button
                    type="button"
                    onClick={swapRoutes}
                    title="Swap origin and destination"
                    className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-600 transition hover:rotate-180 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    ⇄
                  </button>

                  <AirportSelect label="To" value={to} onChange={setTo} />

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Departure
                    </label>
                    <input
                      type="date"
                      min={todayStr}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  {tripType === 'round-trip' ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Return
                      </label>
                      <input
                        type="date"
                        min={date || todayStr}
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Cabin & Seats
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={cabin}
                          onChange={(e) => setCabin(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {['Economy', 'Premium Economy', 'Business', 'First'].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={9}
                          value={passengers}
                          onChange={(e) => setPassengers(Math.max(1, Math.min(9, Number(e.target.value) || 1)))}
                          aria-label="Passengers"
                          className="w-16 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-center text-sm font-semibold text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Quick dates:</span>
                    {[
                      { label: 'Today', days: 0 },
                      { label: 'Tomorrow', days: 1 },
                      { label: '+3 Days', days: 3 },
                      { label: '+1 Week', days: 7 },
                      { label: '+1 Month', days: 30 },
                    ].map((chip) => {
                      const val = defaultTravelDate(chip.days);
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => setDate(val)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            date === val
                              ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-300'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98] sm:w-auto"
                  >
                    Search Flights →
                  </button>
                </div>
              </>
            )}

            {tab === 'hotels' && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.7fr_auto] lg:items-end">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Destination City</label>
                  <select
                    value={hotelCity}
                    onChange={(e) => setHotelCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">All destinations</option>
                    {DESTINATIONS.map((c) => (
                      <option key={c.code} value={c.cityId}>
                        {c.flag} {c.city}, {c.country}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Check-in</label>
                  <input
                    type="date"
                    min={todayStr}
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Check-out</label>
                  <input
                    type="date"
                    min={checkIn || todayStr}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Guests</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={guests}
                    onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                >
                  Search Hotels →
                </button>
              </div>
            )}

            {tab === 'itineraries' && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Destination or Keyword
                  </label>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search public itineraries (e.g. Cairo, Tokyo, Paris)..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
                >
                  Explore Itineraries →
                </button>
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Interactive World Map Explorer */}
      <WorldExplorerMap initialOrigin="CAI" initialDestination="DXB" />

      {/* Trending Non-Stop Flight Routes */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Instant Non-Stop Routes</h2>
            <p className="text-sm text-slate-500">Jump straight into live flights with 5 daily timings & full cabin seat maps.</p>
          </div>
          <Link href="/flights" className="text-sm font-semibold text-blue-600 hover:underline">
            All routes →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRENDING_ROUTES.map((r) => (
            <Link
              key={r.label}
              href={`/flights?from=${r.from}&to=${r.to}&date=${defaultTravelDate(1)}`}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                  {r.badge}
                </span>
                <span className="text-xs font-semibold text-slate-400">{r.time}</span>
              </div>
              <p className="mt-3 text-lg font-extrabold text-slate-900">{r.label}</p>
              <p className="mt-1 text-xs font-semibold text-blue-600 transition group-hover:translate-x-1">
                See tomorrow&apos;s flights →
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Destinations */}
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Signature Destinations</h2>
            <p className="text-sm text-slate-500">Click any city to browse curated hotels and local stays.</p>
          </div>
          <Link href="/explore" className="text-sm font-semibold text-blue-600 hover:underline">
            Open full atlas →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DESTINATIONS.slice(0, 6).map((d) => (
            <Link
              key={d.code}
              href={`/hotels?country=${d.countryCode}&city=${d.cityId}`}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <div className={`mb-4 flex h-28 items-end justify-between rounded-xl bg-gradient-to-br ${d.gradient} p-4 text-white`}>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
                    {d.flag} {d.country}
                  </span>
                  <h3 className="text-xl font-bold">{d.city}</h3>
                </div>
                <span className="rounded-lg bg-white/20 px-2.5 py-1 font-mono text-xs font-bold backdrop-blur-xs">
                  {d.code}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium text-slate-600">{d.tagline}</span>
                <span className="shrink-0 font-semibold text-blue-600 transition group-hover:translate-x-1">Stays →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Platform Features */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: '💺', title: 'Whole-Plane Seat Map', desc: 'Inspect First to Economy rows and press seats directly onto the jet.', href: '/flights' },
          { icon: '🌍', title: 'Interactive World Map', desc: 'Click any country for tips, live local clocks, hotels & flights.', href: '/explore' },
          { icon: '🗺', title: 'Trip Itineraries', desc: 'Organize day-by-day plans, budgets, and linked bookings.', href: '/itineraries/public' },
          { icon: '✍', title: 'Travel Blog', desc: 'Read stories, photos, and route recommendations.', href: '/blog' },
        ].map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl">
              {card.icon}
            </span>
            <h3 className="mt-3 font-bold text-slate-900">{card.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{card.desc}</p>
          </Link>
        ))}
      </section>

      {/* Interactive FAQ Accordion */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-8">
        <h2 className="mb-4 text-xl font-bold text-slate-900">Frequently Asked Questions</h2>
        <div className="divide-y divide-slate-100">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 py-1 text-left font-semibold text-slate-800 transition hover:text-blue-600"
                >
                  <span>{item.q}</span>
                  <span className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                </button>
                {isOpen && (
                  <p className="animate-fade-in mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
