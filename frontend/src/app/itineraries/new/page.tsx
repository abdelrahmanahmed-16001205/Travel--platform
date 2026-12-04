'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Itinerary } from '@/lib/itinerary';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import CountryPicker from '@/components/CountryPicker';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function NewItinerary() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(today());
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<string[]>('/reference-data/countries')
      .then((res) => {
        if (active) setCountries(res);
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

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Enter an itinerary title.');
      return;
    }
    if (!startDate) {
      setError('Choose a start date.');
      return;
    }
    if (selectedCountries.length === 0) {
      setError('Choose at least one country.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await api<Itinerary>('/itineraries', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), countries: selectedCountries, startDate }),
      });
      router.push(`/itineraries/${created._id}/edit`);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Loading countries..." />;

  return (
    <div className="animate-fade-in mx-auto max-w-2xl">
      <div className="mb-6">
        <Link href="/itineraries" className="text-sm font-semibold text-blue-600 hover:text-blue-800">
          Back to my itineraries
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Create a new itinerary</h1>
        <p className="text-sm text-slate-500">
          Pick the countries you want to visit. You can add days, activities and budgets next.
        </p>
      </div>

      <form onSubmit={(event) => void submit(event)} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
          Title
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={100}
            placeholder="Two weeks across Egypt and Jordan"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 sm:max-w-xs">
          Start date
          <input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>

        <CountryPicker
          label="Countries"
          value={selectedCountries}
          options={countries}
          onChange={setSelectedCountries}
          disabled={busy}
          hint="Only countries in the platform airport dataset can be selected."
        />

        <ErrorBox message={error} />

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Link
            href="/itineraries"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Creating...' : 'Create itinerary'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function NewItineraryPage() {
  return (
    <ProtectedRoute>
      <NewItinerary />
    </ProtectedRoute>
  );
}
