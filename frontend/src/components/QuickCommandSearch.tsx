'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { DESTINATIONS, defaultTravelDate } from '@/lib/destinations';
import { cityName, formatMoney } from '@/lib/itinerary';

type HotelMatch = { _id?: string; id?: string; name: string; city: string; country: string; cheapestRoomPrice?: number; stars?: number };
type ItineraryMatch = { _id?: string; id?: string; title: string; countries?: string[] };
type PostMatch = { _id?: string; id?: string; title: string; tags?: string[] };

export default function QuickCommandSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [hotels, setHotels] = useState<HotelMatch[]>([]);
  const [itineraries, setItineraries] = useState<ItineraryMatch[]>([]);
  const [posts, setPosts] = useState<PostMatch[]>([]);
  const [loading, setLoading] = useState(false);

  const tomorrow = useMemo(() => defaultTravelDate(1), []);

  const matchedDestinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DESTINATIONS.slice(0, 6);
    return DESTINATIONS.filter((d) =>
      [d.code, d.city, d.country, d.countryCode, d.tagline].some((v) => v.toLowerCase().includes(q)),
    ).slice(0, 6);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    const timer = setTimeout(() => {
      let alive = true;
      setLoading(true);
      const destCity = matchedDestinations[0]?.cityId ?? '';
      const hotelQuery = q
        ? destCity
          ? `/hotels/search?city=${encodeURIComponent(destCity)}&limit=4`
          : `/hotels/search?limit=6`
        : '/hotels/search?limit=4&sort=rating';

      Promise.all([
        api<{ items?: HotelMatch[] }>(hotelQuery).catch(() => ({ items: [] })),
        api<{ items?: ItineraryMatch[] }>(`/itineraries/public${q ? `?search=${encodeURIComponent(q)}` : ''}`).catch(
          () => ({ items: [] }),
        ),
        api<{ items?: PostMatch[] }>(`/posts${q ? `?search=${encodeURIComponent(q)}` : ''}`).catch(() => ({ items: [] })),
      ])
        .then(([hRes, iRes, pRes]) => {
          if (!alive) return;
          const rawHotels = hRes.items ?? [];
          const filteredHotels = q
            ? rawHotels.filter((h) =>
                [h.name, h.city, h.country].some((v) => v?.toLowerCase().includes(q.toLowerCase())) ||
                matchedDestinations.some((d) => d.cityId === h.city || d.countryCode === h.country),
              )
            : rawHotels;
          setHotels(filteredHotels.slice(0, 4));
          setItineraries((iRes.items ?? []).slice(0, 3));
          setPosts((pRes.items ?? []).slice(0, 3));
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
      return () => {
        alive = false;
      };
    }, 160);
    return () => clearTimeout(timer);
  }, [open, query, matchedDestinations]);

  if (!open) return null;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 px-4 pt-16 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-fade-in w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="text-lg text-blue-600">🔍</span>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Instant search: Dubai, JFK, Cairo hotels, itineraries, blog..."
            className="w-full text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto p-5">
          {/* Instant Flight & Destination Jumps */}
          <div>
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              ✈ Quick Flights & Destinations
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {matchedDestinations.map((d) => {
                const origin = d.code === 'CAI' ? 'DXB' : 'CAI';
                return (
                  <div
                    key={d.code}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 p-2.5 transition hover:border-blue-300 hover:bg-blue-50/30"
                  >
                    <button
                      type="button"
                      onClick={() => go(`/flights?from=${origin}&to=${d.code}&date=${tomorrow}`)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="text-xl">{d.flag}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-slate-900">
                          {d.city} ({d.code})
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          Flights from {origin} · {d.country}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => go(`/hotels?country=${d.countryCode}&city=${d.cityId}`)}
                      className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-blue-600 hover:text-white"
                    >
                      Hotels
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hotels */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">🏨 Hotels & Stays</p>
              {loading && <span className="text-[11px] text-slate-400">Updating...</span>}
            </div>
            {hotels.length === 0 ? (
              <p className="text-xs text-slate-500">Try searching a city or country name.</p>
            ) : (
              <div className="space-y-1.5">
                {hotels.map((h, idx) => {
                  const hotelId = h._id ?? h.id ?? `${h.name}-${idx}`;
                  return (
                    <button
                      key={hotelId}
                      type="button"
                      onClick={() => go(`/hotels/${h._id ?? h.id ?? ''}`)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">{h.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {cityName(h.city)}, {h.country} · {'★'.repeat(h.stars ?? 4)}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-blue-700">
                        {h.cheapestRoomPrice !== undefined ? `${formatMoney(h.cheapestRoomPrice, 'USD')}/nt` : 'View →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Itineraries & Blog */}
          {(itineraries.length > 0 || posts.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {itineraries.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">🗺 Itineraries</p>
                  <div className="space-y-1">
                    {itineraries.map((it, idx) => {
                      const itineraryId = it._id ?? it.id ?? `${it.title}-${idx}`;
                      return (
                        <button
                          key={itineraryId}
                          type="button"
                          onClick={() => go(`/itineraries/${it._id ?? it.id ?? ''}`)}
                          className="block w-full truncate rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {it.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {posts.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">✍ Blog Stories</p>
                  <div className="space-y-1">
                    {posts.map((p, idx) => {
                      const postId = p.id ?? p._id ?? `${p.title}-${idx}`;
                      return (
                        <button
                          key={postId}
                          type="button"
                          onClick={() => go(`/blog/${p.id ?? p._id ?? ''}`)}
                          className="block w-full truncate rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {p.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
