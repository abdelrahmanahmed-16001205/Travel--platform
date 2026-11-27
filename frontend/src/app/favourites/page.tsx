'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';

type FavouriteItem = {
  _id?: string;
  id?: string;
  label?: string;
  title?: string;
  name?: string;
  type?: string;
  targetType?: string;
  targetId?: string;
  subtitle?: string;
  hotel?: { name?: string };
  flight?: { flightNumber?: string };
  target?: { name?: string; flightNumber?: string };
};

type FavouriteList = FavouriteItem[] | { items?: FavouriteItem[]; data?: FavouriteItem[] };

function FavouritesContent() {
  const [items, setItems] = useState<FavouriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toRemove, setToRemove] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'hotel' | 'flight' | 'itinerary'>('all');

  useEffect(() => {
    let active = true;
    api<FavouriteList>('/favourites')
      .then((res) => {
        if (active) setItems(Array.isArray(res) ? res : res.items ?? res.data ?? []);
      })
      .catch((e: unknown) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const remove = async () => {
    if (!toRemove) return;
    try {
      await api(`/favourites/${toRemove}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) });
      setItems((prev) => prev.filter((i) => (i._id ?? i.id) !== toRemove));
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setToRemove(null);
    }
  };

  if (loading) return <Loading text="Loading favourites..." />;

  const filtered = filter === 'all' ? items : items.filter((f) => (f.type ?? f.targetType) === filter);

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Favourites</h1>
          <p className="text-sm text-slate-500">Saved flights, hotels, and itineraries.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'hotel', 'flight', 'itinerary'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                filter === tab
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <ErrorBox message={error} />

      {filtered.length === 0 ? (
        <EmptyState text={filter === 'all' ? 'You have no favourites yet.' : `No saved ${filter}s yet.`} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((f) => {
            const id = f._id ?? f.id ?? '';
            const kind = f.type ?? f.targetType ?? 'item';
            const title = f.label ?? f.title ?? f.name ?? f.target?.name ?? f.target?.flightNumber ?? f.hotel?.name ?? f.flight?.flightNumber ?? `${f.type ?? 'Item'} ${f.targetId ?? ''}`;
            return (
              <li
                key={id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <span className="inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                    {kind}
                  </span>
                  <p className="mt-2 font-semibold text-slate-900">{title}</p>
                  <p className="mt-1 text-sm text-slate-500">{f.subtitle ?? kind}</p>
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-3">
                  <button
                    onClick={() => setToRemove(id)}
                    disabled={!id}
                    className="text-xs font-semibold text-red-600 transition hover:text-red-700 hover:underline disabled:opacity-50"
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!toRemove}
        title="Remove favourite?"
        message="This item will be removed from your favourites."
        onConfirm={remove}
        onCancel={() => setToRemove(null)}
      />
    </div>
  );
}

export default function FavouritesPage() {
  return (
    <ProtectedRoute>
      <FavouritesContent />
    </ProtectedRoute>
  );
}
