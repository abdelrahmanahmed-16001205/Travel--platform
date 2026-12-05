'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { cityName, formatMoney } from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import FavouriteButton from '@/components/FavouriteButton';

type Hotel = { _id: string; name: string; city: string; country: string; photos?: string[]; stars?: number; averageRating?: number; ratingCount?: number; cheapestRoomPrice?: number; amenities?: string[] };
type Result = { items: Hotel[]; page: number; pageSize: number; total: number };
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';

export default function HotelsPage() {
  const [filters, setFilters] = useState({ city: '', country: '', checkIn: '', checkOut: '', guests: '1', rooms: '1', minPrice: '', maxPrice: '', minRating: '', sort: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Result>({ items: [], page: 1, pageSize: 10, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const update = (key: keyof typeof filters, value: string) => setFilters((old) => ({ ...old, [key]: value }));
  const load = useCallback(async (targetPage = page) => {
    setLoading(true); setError('');
    try {
      if ((filters.checkIn || filters.checkOut) && (!filters.checkIn || !filters.checkOut)) throw new Error('Choose both check-in and check-out dates.');
      if (filters.checkIn && filters.checkOut && filters.checkOut <= filters.checkIn) throw new Error('Check-out must be after check-in.');
      const query = new URLSearchParams({ guests: filters.guests, rooms: filters.rooms, page: String(targetPage), limit: '10' });
      Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
      setData(await api<Result>(`/hotels/search?${query.toString()}`));
    } catch (e: unknown) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  }, [filters, page]);
  useEffect(() => { void Promise.resolve().then(() => load(1)); // initial search
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pages = Math.max(1, Math.ceil(data.total / (data.pageSize || 10)));
  return <div className="animate-fade-in space-y-6">
    <header><p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Find your stay</p><h1 className="mt-1 text-3xl font-bold text-slate-900">Hotels</h1><p className="mt-1 text-sm text-slate-500">Compare stays, prices and guest reviews.</p></header>
    <form onSubmit={(e) => { e.preventDefault(); setPage(1); void load(1); }} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-slate-600">Destination city<select className={`${field} mt-1`} value={filters.city} onChange={(e) => update('city', e.target.value)}><option value="">Any city</option>{[{id:'cairo',name:'Cairo'},{id:'dubai',name:'Dubai'},{id:'london',name:'London'},{id:'new_york',name:'New York'},{id:'paris',name:'Paris'},{id:'tokyo',name:'Tokyo'},{id:'riyadh',name:'Riyadh'},{id:'frankfurt',name:'Frankfurt'}].map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-600">Country<select className={`${field} mt-1`} value={filters.country} onChange={(e) => update('country', e.target.value)}><option value="">Any country</option>{[{code:'EG',name:'Egypt'},{code:'AE',name:'United Arab Emirates'},{code:'GB',name:'United Kingdom'},{code:'US',name:'United States'},{code:'FR',name:'France'},{code:'JP',name:'Japan'},{code:'SA',name:'Saudi Arabia'},{code:'DE',name:'Germany'}].map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-600">Check-in<input className={`${field} mt-1`} type="date" value={filters.checkIn} onChange={(e) => update('checkIn', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Check-out<input className={`${field} mt-1`} type="date" min={filters.checkIn || undefined} value={filters.checkOut} onChange={(e) => update('checkOut', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Guests<input className={`${field} mt-1`} type="number" min="1" value={filters.guests} onChange={(e) => update('guests', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Rooms<input className={`${field} mt-1`} type="number" min="1" value={filters.rooms} onChange={(e) => update('rooms', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Minimum price / night<input className={`${field} mt-1`} type="number" min="0" value={filters.minPrice} onChange={(e) => update('minPrice', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Maximum price / night<input className={`${field} mt-1`} type="number" min="0" value={filters.maxPrice} onChange={(e) => update('maxPrice', e.target.value)} /></label>
        <label className="text-xs font-medium text-slate-600">Minimum rating<select className={`${field} mt-1`} value={filters.minRating} onChange={(e) => update('minRating', e.target.value)}><option value="">Any rating</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}+ stars</option>)}</select></label>
        <label className="text-xs font-medium text-slate-600">Sort by<select className={`${field} mt-1`} value={filters.sort} onChange={(e) => update('sort', e.target.value)}><option value="">Recommended</option><option value="price">Lowest price</option><option value="rating">Highest rating</option></select></label>
      </div>
      <button className="mt-4 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Search hotels</button>
    </form>
    <ErrorBox message={error} />
    {loading ? <Loading text="Searching hotels..." /> : data.items.length === 0 ? <EmptyState text="No hotels match these search filters." /> : <>
      <p className="text-sm text-slate-500">{data.total} hotel{data.total === 1 ? '' : 's'} found</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((hotel) => <li key={hotel._id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {hotel.photos?.[0] ? <img src={assetUrl(hotel.photos[0])} alt={hotel.name} className="h-48 w-full object-cover" /> : <div className="flex h-48 items-center justify-center bg-slate-100 text-sm text-slate-400">No photo available</div>}
        <div className="space-y-3 p-5"><div className="flex items-start justify-between gap-2"><h2 className="font-semibold text-slate-900">{hotel.name}</h2><FavouriteButton targetType="hotel" targetId={hotel._id} /></div>
          <p className="text-sm text-slate-500">{cityName(hotel.city)}{hotel.country ? `, ${hotel.country}` : ''}</p><p className="text-sm text-amber-600">{'★'.repeat(Math.max(0, Math.min(5, hotel.stars ?? 0)))} <span className="text-slate-600">{hotel.averageRating ? `${hotel.averageRating.toFixed(1)} / 5` : 'No ratings'} · {hotel.ratingCount ?? 0} reviews</span></p>
          <div className="flex flex-wrap gap-1.5">{(hotel.amenities ?? []).slice(0,4).map((a) => <span key={a} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{a}</span>)}</div>
          <div className="flex items-end justify-between gap-2"><p className="text-sm font-semibold text-slate-900">{hotel.cheapestRoomPrice !== undefined ? `From ${formatMoney(hotel.cheapestRoomPrice, 'USD')} / night` : 'Price unavailable'}</p><Link href={`/hotels/${hotel._id}`} className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700">View Hotel</Link></div>
        </div></li>)}</ul>
      <div className="flex items-center justify-center gap-3"><button disabled={page <= 1} onClick={() => { const p = page - 1; setPage(p); void load(p); }} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {page} of {pages}</span><button disabled={page >= pages} onClick={() => { const p = page + 1; setPage(p); void load(p); }} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40">Next</button></div>
    </>}
  </div>;
}
