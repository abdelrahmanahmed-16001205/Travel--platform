'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { countryName, formatDate, type Itinerary } from '@/lib/itinerary';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';

function MyItineraries() {
  const [items, setItems] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [toDelete, setToDelete] = useState<Itinerary | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    api<Itinerary[] | { items?: Itinerary[] }>('/itineraries/mine')
      .then((res) => {
        if (!active) return;
        setItems(Array.isArray(res) ? res : res.items ?? []);
      })
      .catch((err: unknown) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setError('');
    setSuccess('');
    try {
      await api(`/itineraries/${toDelete._id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: true }),
      });
      setItems((list) => list.filter((item) => item._id !== toDelete._id));
      setSuccess('Itinerary deleted.');
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  if (loading) return <Loading text="Loading your itineraries..." />;

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Your trips</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">My Itineraries</h1>
          <p className="text-sm text-slate-500">Plan days, activities, budgets and bookings in one place.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/itineraries/public"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Explore public trips
          </Link>
          <Link
            href="/itineraries/new"
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            New itinerary
          </Link>
        </div>
      </div>

      <div className="space-y-3">
        <ErrorBox message={error} />
        <SuccessBox message={success} />
      </div>

      {items.length === 0 ? (
        <EmptyState text="You have not created an itinerary yet." />
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={item._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">{item.title}</h2>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      item.visibility === 'Public'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.visibility}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Starts {formatDate(item.startDate)} - {item.days?.length ?? 0} day
                  {(item.days?.length ?? 0) === 1 ? '' : 's'}
                </p>
                <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                  {(item.countries ?? []).map((code) => countryName(code)).join(', ') || 'No countries selected'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex gap-3 text-xs font-semibold">
                  <Link href={`/itineraries/${item._id}/edit`} className="text-blue-600 transition hover:text-blue-800">
                    Edit
                  </Link>
                  {item.visibility === 'Public' && (
                    <Link href={`/itineraries/${item._id}`} className="text-slate-600 transition hover:text-slate-900">
                      View
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setToDelete(item)}
                  className="text-xs font-semibold text-red-600 transition hover:text-red-800"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete itinerary?"
        message={
          toDelete
            ? `"${toDelete.title}" and all of its days, activities and budget entries will be permanently deleted.`
            : ''
        }
        onCancel={() => setToDelete(null)}
        onConfirm={() => void remove()}
      />
      {deleting && <p className="mt-3 text-center text-xs font-medium text-slate-500">Deleting...</p>}
    </div>
  );
}

export default function ItinerariesPage() {
  return (
    <ProtectedRoute>
      <MyItineraries />
    </ProtectedRoute>
  );
}
