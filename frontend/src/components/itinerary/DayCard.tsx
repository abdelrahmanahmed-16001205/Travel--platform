'use client';
/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import { api, assetUrl } from '@/lib/api';
import { CURRENCIES, PLATFORM_CURRENCY } from '@/lib/constants';
import {
  BUDGET_CATEGORIES,
  TRANSPORT_MODES,
  cityName,
  formatDate,
  formatMoney,
  type ItineraryActivity,
  type ItineraryDay,
} from '@/lib/itinerary';
import ErrorBox from '../ErrorBox';
import ImageUpload from '../ImageUpload';
import type { AskConfirm, RunAction } from './types';

type Props = {
  itineraryId: string;
  day: ItineraryDay;
  cities: string[];
  busy: boolean;
  isLast: boolean;
  run: RunAction;
  askConfirm: AskConfirm;
};

type ActivityFormProps = {
  initial?: ItineraryActivity;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    description: string;
    time: string;
    cost?: number;
    currency?: string;
    images: string[];
  }) => Promise<boolean>;
};

function ActivityForm({ initial, busy, onCancel, onSubmit }: ActivityFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [time, setTime] = useState(initial?.time ?? '');
  const [cost, setCost] = useState(initial?.cost !== undefined ? String(initial.cost) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? PLATFORM_CURRENCY);
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Activity name is required.');
      return;
    }
    const parsedCost = cost.trim() === '' ? undefined : Number(cost);
    if (parsedCost !== undefined && (!Number.isFinite(parsedCost) || parsedCost < 0)) {
      setError('Cost must be a non-negative number.');
      return;
    }
    setError('');
    const saved = await onSubmit({
      name: name.trim(),
      description: description.trim(),
      time: time.trim(),
      cost: parsedCost,
      currency: parsedCost === undefined ? undefined : currency,
      images,
    });
    if (saved) onCancel();
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Activity name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Museum visit"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Time
          <input
            value={time}
            onChange={(event) => setTime(event.target.value)}
            placeholder="09:30"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
        Description
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
          placeholder="What will you do there?"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Cost
          <input
            type="number"
            min="0"
            step="0.01"
            value={cost}
            onChange={(event) => setCost(event.target.value)}
            placeholder="0.00"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Currency
          <select
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CURRENCIES.map((item) => (
              <option key={item.code} value={item.code}>{item.code}</option>
            ))}
          </select>
        </label>
      </div>
      <ImageUpload value={images} onChange={setImages} max={5} label="Activity images" />
      <ErrorBox message={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Saving...' : initial ? 'Save activity' : 'Add activity'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-white"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function DayCard({ itineraryId, day, cities, busy, isLast, run, askConfirm }: Props) {
  const [city, setCity] = useState(day.city);
  const [notes, setNotes] = useState(day.notes ?? '');
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [editingActivity, setEditingActivity] = useState<number | null>(null);
  const [budgetForm, setBudgetForm] = useState<{ category: string; amount: string; currency: string }>({
    category: BUDGET_CATEGORIES[0],
    amount: '',
    currency: PLATFORM_CURRENCY,
  });
  const [transportForm, setTransportForm] = useState<{
    mode: string;
    fromCity: string;
    toCity: string;
    amount: string;
    currency: string;
  }>({
    mode: TRANSPORT_MODES[0],
    fromCity: day.city,
    toCity: cities[0] ?? day.city,
    amount: '',
    currency: PLATFORM_CURRENCY,
  });
  const [localError, setLocalError] = useState('');

  const saveDay = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!city) {
      setLocalError('Choose a city for this day.');
      return;
    }
    setLocalError('');
    await run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}`, {
          method: 'PATCH',
          body: JSON.stringify({ city, notes }),
        }),
      'Day updated.',
    );
  };

  const moveDay = async (position: number) => {
    await run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/move`, {
          method: 'PATCH',
          body: JSON.stringify({ position }),
        }),
      'Day reordered.',
    );
  };

  const deleteDay = () => {
    askConfirm({
      title: `Delete day ${day.number}?`,
      message: 'The day, its activities, budget and transport entries will be removed.',
      success: 'Day deleted.',
      action: () =>
        api(`/itineraries/${itineraryId}/days/${day.number}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        }),
    });
  };

  const addActivity = async (payload: {
    name: string;
    description: string;
    time: string;
    cost?: number;
    images: string[];
  }) => {
    return run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/activities`, {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      'Activity added.',
    );
  };

  const saveActivity = async (
    index: number,
    payload: { name: string; description: string; time: string; cost?: number; images: string[] },
  ) => {
    return run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/activities/${index}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
      'Activity updated.',
    );
  };

  const deleteActivity = (index: number) => {
    askConfirm({
      title: 'Delete activity?',
      message: 'This activity and its images will be removed from the day.',
      success: 'Activity deleted.',
      action: () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/activities/${index}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        }),
    });
  };

  const addBudget = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(budgetForm.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      setLocalError('Enter a non-negative budget amount.');
      return;
    }
    setLocalError('');
    const saved = await run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/budget`, {
          method: 'POST',
          body: JSON.stringify({ ...budgetForm, amount }),
        }),
      'Budget item added.',
    );
    if (saved) setBudgetForm({ category: BUDGET_CATEGORIES[0], amount: '', currency: PLATFORM_CURRENCY });
  };

  const deleteBudget = (index: number) => {
    askConfirm({
      title: 'Delete budget item?',
      message: 'This budget entry will be removed from the day.',
      success: 'Budget item deleted.',
      action: () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/budget/${index}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        }),
    });
  };

  const addTransport = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(transportForm.amount);
    if (!transportForm.fromCity || !transportForm.toCity) {
      setLocalError('Choose both cities for the transport leg.');
      return;
    }
    if (!Number.isFinite(amount) || amount < 0) {
      setLocalError('Enter a non-negative transport cost.');
      return;
    }
    setLocalError('');
    const saved = await run(
      () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/transport`, {
          method: 'POST',
          body: JSON.stringify({ ...transportForm, amount }),
        }),
      'Transport cost added.',
    );
    if (saved) {
      setTransportForm({
        mode: TRANSPORT_MODES[0],
        fromCity: day.city,
        toCity: cities[0] ?? day.city,
        amount: '',
        currency: PLATFORM_CURRENCY,
      });
    }
  };

  const deleteTransport = (index: number) => {
    askConfirm({
      title: 'Delete transport cost?',
      message: 'This transport entry will be removed from the day.',
      success: 'Transport cost deleted.',
      action: () =>
        api(`/itineraries/${itineraryId}/days/${day.number}/transport/${index}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        }),
    });
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Day {day.number}</h3>
          <p className="text-xs text-slate-500">
            {formatDate(day.date)} {day.date ? '-' : ''} {cityName(day.city)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void moveDay(day.number - 1)}
            disabled={busy || day.number <= 1}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            Up
          </button>
          <button
            type="button"
            onClick={() => void moveDay(day.number + 1)}
            disabled={busy || isLast}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            Down
          </button>
          <button
            type="button"
            onClick={deleteDay}
            disabled={busy}
            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-40"
          >
            Delete day
          </button>
        </div>
      </div>

      <form onSubmit={(event) => void saveDay(event)} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          City
          <select
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {!cities.includes(city) && <option value={city}>{cityName(city)}</option>}
            {cities.map((item) => (
              <option key={item} value={item}>
                {cityName(item)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Notes
          <input
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Arrival, check-in, reminders..."
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Save day
          </button>
        </div>
      </form>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-800">Activities</h4>
          {!showActivityForm && editingActivity === null && (
            <button
              type="button"
              onClick={() => setShowActivityForm(true)}
              className="text-xs font-semibold text-blue-600 transition hover:text-blue-800"
            >
              + Add activity
            </button>
          )}
        </div>

        {(day.activities ?? []).length === 0 && !showActivityForm ? (
          <p className="mt-2 text-sm text-slate-500">No activities planned for this day.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {(day.activities ?? []).map((activity, index) => (
              <li key={activity._id ?? `${activity.name}-${index}`} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{activity.name}</p>
                    <div className="mt-0.5 flex flex-wrap gap-2 text-xs text-slate-500">
                      {activity.time && <span>{activity.time}</span>}
                      {activity.cost !== undefined && <span>{formatMoney(activity.cost, activity.currency ?? PLATFORM_CURRENCY)}</span>}
                    </div>
                  </div>
                  {editingActivity !== index && (
                    <div className="flex gap-3 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setEditingActivity(index)}
                        className="text-blue-600 transition hover:text-blue-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteActivity(index)}
                        className="text-red-600 transition hover:text-red-800"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
                {activity.description && (
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{activity.description}</p>
                )}
                {(activity.images ?? []).length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {(activity.images ?? []).map((image, imageIndex) => (
                      <img
                        key={`${image}-${imageIndex}`}
                        src={assetUrl(image)}
                        alt={`${activity.name} ${imageIndex + 1}`}
                        className="h-20 w-full rounded-lg border border-slate-200 object-cover"
                      />
                    ))}
                  </div>
                )}
                {editingActivity === index && (
                  <ActivityForm
                    initial={activity}
                    busy={busy}
                    onCancel={() => setEditingActivity(null)}
                    onSubmit={(payload) => saveActivity(index, payload)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {showActivityForm && (
          <ActivityForm
            busy={busy}
            onCancel={() => setShowActivityForm(false)}
            onSubmit={addActivity}
          />
        )}
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <h4 className="text-sm font-semibold text-slate-800">Budget items</h4>
        {(day.budget ?? []).length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">No budget items yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(day.budget ?? []).map((entry, index) => (
              <li key={entry._id ?? `${entry.category}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-slate-800">{entry.category}</p>
                  <p className="text-xs text-slate-500">{formatMoney(entry.amount, entry.currency)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteBudget(index)}
                  className="text-xs font-semibold text-red-600 transition hover:text-red-800"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(event) => void addBudget(event)} className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_0.8fr_0.8fr_auto]">
          <select
            value={budgetForm.category}
            onChange={(event) => setBudgetForm((form) => ({ ...form, category: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {BUDGET_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            value={budgetForm.amount}
            onChange={(event) => setBudgetForm((form) => ({ ...form, amount: event.target.value }))}
            placeholder="Amount"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <select
            value={budgetForm.currency}
            onChange={(event) => setBudgetForm((form) => ({ ...form, currency: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CURRENCIES.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            Add
          </button>
        </form>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <h4 className="text-sm font-semibold text-slate-800">Intercity transport</h4>
        {(day.transport ?? []).length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">No intercity transport yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(day.transport ?? []).map((entry, index) => (
              <li key={entry._id ?? `${entry.mode}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {entry.mode}: {cityName(entry.fromCity)} to {cityName(entry.toCity)}
                  </p>
                  <p className="text-xs text-slate-500">{formatMoney(entry.amount, entry.currency)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTransport(index)}
                  className="text-xs font-semibold text-red-600 transition hover:text-red-800"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={(event) => void addTransport(event)} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={transportForm.mode}
            onChange={(event) => setTransportForm((form) => ({ ...form, mode: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {TRANSPORT_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
          <select
            value={transportForm.fromCity}
            onChange={(event) => setTransportForm((form) => ({ ...form, fromCity: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {!cities.includes(transportForm.fromCity) && (
              <option value={transportForm.fromCity}>{cityName(transportForm.fromCity)}</option>
            )}
            {cities.map((item) => (
              <option key={item} value={item}>
                {cityName(item)}
              </option>
            ))}
          </select>
          <select
            value={transportForm.toCity}
            onChange={(event) => setTransportForm((form) => ({ ...form, toCity: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {!cities.includes(transportForm.toCity) && (
              <option value={transportForm.toCity}>{cityName(transportForm.toCity)}</option>
            )}
            {cities.map((item) => (
              <option key={item} value={item}>
                {cityName(item)}
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0"
            step="0.01"
            value={transportForm.amount}
            onChange={(event) => setTransportForm((form) => ({ ...form, amount: event.target.value }))}
            placeholder="Amount"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <select
            value={transportForm.currency}
            onChange={(event) => setTransportForm((form) => ({ ...form, currency: event.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CURRENCIES.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            Add
          </button>
        </form>
      </div>

      <ErrorBox message={localError} />
    </article>
  );
}
