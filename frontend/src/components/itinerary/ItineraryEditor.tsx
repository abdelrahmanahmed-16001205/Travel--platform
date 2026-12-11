'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { PLATFORM_CURRENCY } from '@/lib/constants';
import { downloadItineraryPdf } from '@/lib/download';
import {
  cityName,
  formatDate,
  type FlightBookingOption,
  type HotelBookingOption,
  type Itinerary,
  type ItineraryBudgetResponse,
  type ItineraryFlightsResponse,
  type ItineraryHotelsResponse,
} from '@/lib/itinerary';
import ErrorBox from '../ErrorBox';
import SuccessBox from '../SuccessBox';
import Loading from '../Loading';
import ConfirmDialog from '../ConfirmDialog';
import CountryPicker from '../CountryPicker';
import DayCard from './DayCard';
import BudgetSummary from './BudgetSummary';
import BookingsPanel from './BookingsPanel';
import type { AskConfirm, ConfirmRequest, RunAction } from './types';

export default function ItineraryEditor({ id }: { id: string }) {
  const router = useRouter();
  const initialized = useRef(false);

  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [budget, setBudget] = useState<ItineraryBudgetResponse | null>(null);
  const [budgetCurrency, setBudgetCurrency] = useState(PLATFORM_CURRENCY);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState('');
  const [hotels, setHotels] = useState<ItineraryHotelsResponse | null>(null);
  const [flights, setFlights] = useState<ItineraryFlightsResponse | null>(null);
  const [hotelBookings, setHotelBookings] = useState<HotelBookingOption[]>([]);
  const [flightBookings, setFlightBookings] = useState<FlightBookingOption[]>([]);

  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<'Private' | 'Public'>('Private');

  const [newDayCity, setNewDayCity] = useState('');
  const [newDayNotes, setNewDayNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const load = async (showSpinner: boolean, targetCurrency = budgetCurrency) => {
    if (showSpinner) setLoading(true);
    try {
      const [it, countryList, cityList] = await Promise.all([
        api<Itinerary>(`/itineraries/${id}`),
        api<string[]>('/reference-data/countries'),
        api<string[]>('/reference-data/cities'),
      ]);
      setItinerary(it);
      setCountries(countryList);
      setCities(cityList);

      if (!initialized.current) {
        initialized.current = true;
        setTitle(it.title);
        setStartDate(it.startDate ? it.startDate.slice(0, 10) : '');
        setSelectedCountries(it.countries ?? []);
        setVisibility(it.visibility === 'Public' ? 'Public' : 'Private');
        setNewDayCity(it.days?.at(-1)?.city ?? cityList[0] ?? '');
      }

      const [budgetRes, hotelRes, flightRes, hotelBookingRes, flightBookingRes] = await Promise.all([
        api<ItineraryBudgetResponse>(`/itineraries/${id}/budget?currency=${targetCurrency}`).catch(() => null),
        api<ItineraryHotelsResponse>(`/itineraries/${id}/hotels`).catch(() => null),
        api<ItineraryFlightsResponse>(`/itineraries/${id}/flights`).catch(() => null),
        api<{ items?: HotelBookingOption[] }>('/hotel-bookings?limit=100').catch(() => null),
        api<{ items?: FlightBookingOption[] }>('/flight-bookings?limit=100&status=Confirmed').catch(() => null),
      ]);

      if (budgetRes) setBudget(budgetRes);
      if (hotelRes) setHotels(hotelRes);
      if (flightRes) setFlights(flightRes);
      if (hotelBookingRes?.items) setHotelBookings(hotelBookingRes.items);
      if (flightBookingRes?.items) setFlightBookings(flightBookingRes.items);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    // The editor is scoped to one itinerary id.
    void Promise.resolve().then(() => load(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const run: RunAction = async (action, successMessage) => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(successMessage);
      await load(false);
      return true;
    } catch (err: unknown) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const askConfirm: AskConfirm = (request) => setConfirm(request);

  const saveDetails = async (event: React.FormEvent) => {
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
    await run(
      () =>
        api(`/itineraries/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            startDate,
            countries: selectedCountries,
            visibility,
          }),
        }),
      'Itinerary details saved.',
    );
  };

  const addDay = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newDayCity) {
      setError('Choose a city for the new day.');
      return;
    }
    const saved = await run(
      () =>
        api(`/itineraries/${id}/days`, {
          method: 'POST',
          body: JSON.stringify({ city: newDayCity, notes: newDayNotes }),
        }),
      'Day added.',
    );
    if (saved) setNewDayNotes('');
  };

  const changeCurrency = async (next: string) => {
    setBudgetCurrency(next);
    setBudgetLoading(true);
    setBudgetError('');
    try {
      const res = await api<ItineraryBudgetResponse>(`/itineraries/${id}/budget?currency=${next}`);
      setBudget(res);
    } catch (err: unknown) {
      setBudgetError(errorMessage(err));
    } finally {
      setBudgetLoading(false);
    }
  };

  const downloadPdf = async () => {
    if (!itinerary) return;
    setError('');
    try {
      await downloadItineraryPdf(id, itinerary.title);
    } catch (err: unknown) {
      setError(errorMessage(err));
    }
  };

  const deleteItinerary = () => {
    askConfirm({
      title: 'Delete itinerary?',
      message: 'The itinerary and every day, activity and budget entry inside it will be permanently removed.',
      success: 'Itinerary deleted.',
      action: async () => {
        await api(`/itineraries/${id}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        });
        router.push('/itineraries');
      },
    });
  };

  if (loading) return <Loading text="Loading itinerary editor..." />;

  if (!itinerary) {
    return (
      <div className="space-y-4">
        <ErrorBox message={error || 'This itinerary could not be loaded.'} />
        <Link href="/itineraries" className="text-sm font-semibold text-blue-600 hover:text-blue-800">
          Back to my itineraries
        </Link>
      </div>
    );
  }

  const days = [...(itinerary.days ?? [])].sort((a, b) => a.number - b.number);

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Itinerary editor</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{itinerary.title}</h1>
          <p className="text-sm text-slate-500">
            {itinerary.countries.length} countries - starts {formatDate(itinerary.startDate)} - {days.length} day
            {days.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/itineraries"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            My itineraries
          </Link>
          {itinerary.visibility === 'Public' && (
            <Link
              href={`/itineraries/${id}`}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              View public page
            </Link>
          )}
          <button
            type="button"
            onClick={() => void downloadPdf()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Download PDF
          </button>
          <button
            type="button"
            onClick={deleteItinerary}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={success} />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Itinerary details</h2>
        <form onSubmit={(event) => void saveDetails(event)} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Title
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
              Start date
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </label>
          </div>

          <CountryPicker
            label="Countries"
            value={selectedCountries}
            options={countries}
            onChange={setSelectedCountries}
            disabled={busy}
            hint="Countries come from the platform airport dataset."
          />

          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700 sm:max-w-xs">
            Visibility
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value === 'Public' ? 'Public' : 'Private')}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="Private">Private</option>
              <option value="Public">Public</option>
            </select>
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save details'}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Days</h2>
            <p className="text-sm text-slate-500">Reorder days, edit the city and notes, and add activities.</p>
          </div>
        </div>

        <form
          onSubmit={(event) => void addDay(event)}
          className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_1.4fr_auto]"
        >
          <select
            value={newDayCity}
            onChange={(event) => setNewDayCity(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {!cities.includes(newDayCity) && newDayCity && (
              <option value={newDayCity}>{cityName(newDayCity)}</option>
            )}
            {cities.map((city) => (
              <option key={city} value={city}>
                {cityName(city)}
              </option>
            ))}
          </select>
          <input
            value={newDayNotes}
            onChange={(event) => setNewDayNotes(event.target.value)}
            placeholder="Optional notes for the new day"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            Add day
          </button>
        </form>

        {days.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Add your first day to start planning activities.
          </p>
        ) : (
          days.map((day, index) => (
            <DayCard
              key={`${day._id ?? day.number}-${day.number}-${day.city}-${day.notes ?? ''}`}
              itineraryId={id}
              day={day}
              cities={cities}
              busy={busy}
              isLast={index === days.length - 1}
              run={run}
              askConfirm={askConfirm}
            />
          ))
        )}
      </section>

      <BudgetSummary
        budget={budget}
        currency={budgetCurrency}
        onCurrencyChange={(next) => void changeCurrency(next)}
        loading={budgetLoading}
        error={budgetError}
      />

      <BookingsPanel
        itineraryId={id}
        startDate={itinerary.startDate}
        days={days}
        hotels={hotels}
        flights={flights}
        hotelBookings={hotelBookings}
        flightBookings={flightBookings}
        busy={busy}
        run={run}
        askConfirm={askConfirm}
      />

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const current = confirm;
          setConfirm(null);
          if (current) void run(current.action, current.success);
        }}
      />
    </div>
  );
}
