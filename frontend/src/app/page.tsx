'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { COUNTRIES } from '@/lib/constants';

type Tab = 'flights' | 'hotels' | 'itineraries';

const DESTINATIONS = [
  { city: 'Cairo', code: 'CAI', country: 'Egypt', tag: 'Pyramids & Nile', gradient: 'from-amber-500 to-orange-600' },
  { city: 'Dubai', code: 'DXB', country: 'UAE', tag: 'Skyline & Desert', gradient: 'from-sky-500 to-blue-700' },
  { city: 'Istanbul', code: 'IST', country: 'Turkey', tag: 'Bosphorus & History', gradient: 'from-rose-500 to-red-700' },
  { city: 'Paris', code: 'CDG', country: 'France', tag: 'Art & Cafés', gradient: 'from-indigo-500 to-purple-700' },
  { city: 'London', code: 'LHR', country: 'UK', tag: 'Culture & Parks', gradient: 'from-emerald-500 to-teal-700' },
  { city: 'Tokyo', code: 'HND', country: 'Japan', tag: 'Neon & Tradition', gradient: 'from-fuchsia-500 to-pink-700' },
];

const FAQS = [
  {
    q: 'How do flight and hotel holds work?',
    a: 'When you reserve a flight or hotel room, your booking is held temporarily while you review provider policies and complete payment via Stripe.',
  },
  {
    q: 'What happens if my payment is declined?',
    a: 'You will see the error immediately and can retry payment directly from the payment status page without losing your booking.',
  },
  {
    q: 'Can I build and share trip itineraries?',
    a: 'Yes! Create day-by-day itineraries with activities, budgets, and transport costs, and keep them private or publish them for the community.',
  },
];

export default function Home() {
  const { user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('flights');
  const [from, setFrom] = useState('CAI');
  const [to, setTo] = useState('DXB');
  const [city, setCity] = useState('CAI');
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'flights') {
      const params = new URLSearchParams();
      if (from.trim()) params.set('from', from.trim().toUpperCase());
      if (to.trim()) params.set('to', to.trim().toUpperCase());
      router.push(`/flights${params.toString() ? `?${params}` : ''}`);
    } else if (tab === 'hotels') {
      const params = new URLSearchParams();
      if (city.trim()) params.set('city', city.trim().toUpperCase());
      router.push(`/hotels${params.toString() ? `?${params}` : ''}`);
    } else {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      router.push(`/itineraries/public${params.toString() ? `?${params}` : ''}`);
    }
  };

  const swapRoutes = () => {
    setFrom(to);
    setTo(from);
  };

  return (
    <div className="flex flex-col gap-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-blue-900 to-sky-700 p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-blue-400/20 blur-3xl" />

        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-sky-100 backdrop-blur-xs">
            ✈ {user ? `Welcome back, ${user.name || user.email}` : 'Flights • Hotels • Itineraries • Community'}
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
            Plan every mile of your next journey.
          </h1>
          <p className="mt-3 text-base text-sky-100/90 sm:text-lg">
            Compare flights, reserve top hotels, organize day-by-day itineraries, and share stories with fellow travellers.
          </p>
        </div>

        {/* Interactive Quick Search Widget */}
        <div className="relative z-10 mt-8 rounded-2xl bg-white p-4 text-slate-900 shadow-lg sm:p-5">
          <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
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

          <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {tab === 'flights' && (
              <>
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">From</label>
                  <select
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Select origin</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.country} — {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={swapRoutes}
                  title="Swap origin and destination"
                  className="self-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-100 active:scale-95 sm:mb-0.5"
                >
                  ⇄
                </button>
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">To</label>
                  <select
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Select destination</option>
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.country} — {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {tab === 'hotels' && (
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Destination</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">Select destination</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.country} — {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {tab === 'itineraries' && (
              <div className="flex-1">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Destination or Keyword</label>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search public itineraries..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            )}

            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98]"
            >
              Search →
            </button>
          </form>
        </div>
      </section>

      {/* Popular Destinations */}
      <section>
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Popular Destinations</h2>
            <p className="text-sm text-slate-500">Click any destination to explore flights and stays.</p>
          </div>
          <Link href="/hotels" className="text-sm font-semibold text-blue-600 hover:underline">
            Browse all →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DESTINATIONS.map((d) => (
            <Link
              key={d.code}
              href={`/hotels?city=${d.code}`}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-1 hover:shadow-md"
            >
              <div className={`mb-4 flex h-24 items-end justify-between rounded-xl bg-gradient-to-br ${d.gradient} p-4 text-white`}>
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider opacity-85">{d.country}</span>
                  <h3 className="text-xl font-bold">{d.city}</h3>
                </div>
                <span className="rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold backdrop-blur-xs">
                  {d.code}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-600">{d.tag}</span>
                <span className="font-semibold text-blue-600 transition group-hover:translate-x-1">Explore →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Platform Features */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: '✈', title: 'Book Flights', desc: 'Search routes, pick cabins, and hold seats.', href: '/flights' },
          { icon: '🏨', title: 'Reserve Hotels', desc: 'Compare rooms, amenities, and policies.', href: '/hotels' },
          { icon: '🗺', title: 'Trip Itineraries', desc: 'Plan days, activities, and budgets.', href: '/itineraries/public' },
          { icon: '✍', title: 'Travel Blog', desc: 'Read stories and tips from travellers.', href: '/blog' },
        ].map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-lg">
              {card.icon}
            </span>
            <h3 className="mt-3 font-bold text-slate-900">{card.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{card.desc}</p>
          </Link>
        ))}
      </section>

      {/* Interactive FAQ Accordion */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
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
