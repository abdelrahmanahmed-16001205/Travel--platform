'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, assetUrl, errorMessage, loginRedirectUrl } from '@/lib/api';
import { PLATFORM_CURRENCY } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { downloadItineraryPdf } from '@/lib/download';
import {
  cityName,
  countryName,
  formatDate,
  formatMoney,
  ownerName,
  type Itinerary,
  type ItineraryBudgetResponse,
  type ItineraryFlightsResponse,
  type ItineraryHotelsResponse,
} from '@/lib/itinerary';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import FavouriteButton from '@/components/FavouriteButton';
import BudgetSummary from '@/components/itinerary/BudgetSummary';
import ReportButton from '@/components/ReportButton';

function itineraryOwnerId(itinerary: Itinerary): string {
  const owner = itinerary.ownerId;
  if (!owner) return '';
  return typeof owner === 'string' ? owner : owner._id ?? '';
}

export default function PublicItineraryDetailPage({ initialItinerary = null }: { initialItinerary?: Itinerary | null }) {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const router = useRouter();
  const { user } = useAuth();

  const [itinerary, setItinerary] = useState<Itinerary | null>(initialItinerary);
  const [budget, setBudget] = useState<ItineraryBudgetResponse | null>(null);
  const [currency, setCurrency] = useState(PLATFORM_CURRENCY);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState('');
  const [hotels, setHotels] = useState<ItineraryHotelsResponse | null>(null);
  const [flights, setFlights] = useState<ItineraryFlightsResponse | null>(null);
  const [loading, setLoading] = useState(!initialItinerary);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [cloning, setCloning] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      setLoading(!initialItinerary);
      setError('');
      try {
        const res = initialItinerary ?? await api<Itinerary>(`/itineraries/${id}`);
        if (!active) return;
        setItinerary(res);
        const [budgetRes, hotelRes, flightRes] = await Promise.all([
          api<ItineraryBudgetResponse>(`/itineraries/${id}/budget?currency=${PLATFORM_CURRENCY}`).catch(() => null),
          api<ItineraryHotelsResponse>(`/itineraries/${id}/hotels`).catch(() => null),
          api<ItineraryFlightsResponse>(`/itineraries/${id}/flights`).catch(() => null),
        ]);
        if (!active) return;
        if (budgetRes) setBudget(budgetRes);
        if (hotelRes) setHotels(hotelRes);
        if (flightRes) setFlights(flightRes);
      } catch (err: unknown) {
        if (active) setError(errorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [id, initialItinerary]);

  const changeCurrency = async (next: string) => {
    setCurrency(next);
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

  const clone = async () => {
    if (!user) {
      router.push(loginRedirectUrl());
      return;
    }
    setCloning(true);
    setError('');
    setSuccess('');
    try {
      const copy = await api<Itinerary>(`/itineraries/${id}/clone`, { method: 'POST' });
      setSuccess('Itinerary cloned to your trips.');
      router.push(`/itineraries/${copy._id}/edit`);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setCloning(false);
    }
  };

  const downloadPdf = async () => {
    if (!itinerary) return;
    setDownloading(true);
    setError('');
    try {
      await downloadItineraryPdf(id, itinerary.title);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <Loading text="Loading itinerary..." />;

  if (!itinerary) {
    return (
      <div className="space-y-4">
        <ErrorBox message={error || 'This itinerary is not available.'} />
        <Link href="/itineraries/public" className="text-sm font-semibold text-blue-600 hover:text-blue-800">
          Back to public itineraries
        </Link>
      </div>
    );
  }

  const days = [...(itinerary.days ?? [])].sort((a, b) => a.number - b.number);
  const isOwner = Boolean(user && itineraryOwnerId(itinerary) === (user._id ?? user.id ?? ''));
  const linkedHotels = (hotels?.linked ?? []).filter((link) => link.type === 'hotel');
  const linkedFlights = (flights?.linked ?? []).filter((link) => link.type === 'flight');

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Public itinerary</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{itinerary.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            By {ownerName(itinerary.ownerId ?? null)} - starts {formatDate(itinerary.startDate)} - {days.length} day
            {days.length === 1 ? '' : 's'}
            {itinerary.clonedFromAuthor ? ` · Cloned from ${itinerary.clonedFromAuthor}` : ''}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            {(itinerary.countries ?? []).map((code) => countryName(code)).join(', ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FavouriteButton targetType="itinerary" targetId={id} />
          <button
            type="button"
            onClick={() => void clone()}
            disabled={cloning}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {cloning ? 'Cloning...' : 'Clone to my trips'}
          </button>
          <button
            type="button"
            onClick={() => void downloadPdf()}
            disabled={downloading}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {downloading ? 'Preparing...' : 'Download PDF'}
          </button>
          {isOwner && (
            <Link
              href={`/itineraries/${id}/edit`}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Edit
            </Link>
          )}
          <ReportButton contentType="itinerary" contentId={id} />
          {user?.role === 'admin' && (
            <>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api(`/admin/content/itinerary/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ action: 'hide', confirm: true }),
                    });
                    router.push('/itineraries/public');
                  } catch (err: unknown) {
                    setError(errorMessage(err));
                  }
                }}
                className="rounded-xl bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800"
              >
                Admin hide
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api(`/admin/content/itinerary/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ action: 'delete', confirm: true }),
                    });
                    router.push('/itineraries/public');
                  } catch (err: unknown) {
                    setError(errorMessage(err));
                  }
                }}
                className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white"
              >
                Admin delete
              </button>
            </>
          )}
        </div>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={success} />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Day-by-day timeline</h2>
        {days.length === 0 ? (
          <div className="mt-4">
            <EmptyState text="This itinerary does not have any days yet." />
          </div>
        ) : (
          <ol className="mt-4 space-y-4">
            {days.map((day) => (
              <li key={day._id ?? day.number} className="relative border-l-2 border-blue-200 pl-5">
                <span className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full bg-blue-600" />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    Day {day.number}: {cityName(day.city)}
                  </h3>
                  <span className="text-xs font-medium text-slate-500">{formatDate(day.date)}</span>
                </div>
                {day.notes && <p className="mt-1 text-sm text-slate-600">{day.notes}</p>}

                {(day.activities ?? []).length > 0 && (
                  <ul className="mt-3 space-y-3">
                    {(day.activities ?? []).map((activity, index) => (
                      <li key={activity._id ?? `${activity.name}-${index}`} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{activity.name}</p>
                          <div className="flex gap-2 text-xs text-slate-500">
                            {activity.time && <span>{activity.time}</span>}
                            {activity.cost !== undefined && <span>{formatMoney(activity.cost, activity.currency ?? PLATFORM_CURRENCY)}</span>}
                          </div>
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
                                className="h-28 w-full rounded-lg border border-slate-200 object-cover"
                              />
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {(day.budget ?? []).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(day.budget ?? []).map((entry, index) => (
                      <span
                        key={entry._id ?? `${entry.category}-${index}`}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                      >
                        {entry.category}: {formatMoney(entry.amount, entry.currency)}
                      </span>
                    ))}
                  </div>
                )}

                {(day.transport ?? []).length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {(day.transport ?? []).map((entry, index) => (
                      <li key={entry._id ?? `${entry.mode}-${index}`} className="text-xs text-slate-500">
                        {entry.mode}: {cityName(entry.fromCity)} to {cityName(entry.toCity)} -{' '}
                        {formatMoney(entry.amount, entry.currency)}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <BudgetSummary
        budget={budget}
        currency={currency}
        onCurrencyChange={(next) => void changeCurrency(next)}
        loading={budgetLoading}
        error={budgetError}
      />

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:grid-cols-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Linked hotels</h2>
          {linkedHotels.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No hotel bookings are linked to this itinerary.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {linkedHotels.map((link) => (
                <li key={`${link.type}-${link.bookingId}`} className="rounded-xl border border-slate-200 px-3 py-2">
                  <p className="text-sm font-medium text-slate-800">{link.summary || link.reference}</p>
                  <p className="text-xs text-slate-500">Reference {link.reference}</p>
                </li>
              ))}
            </ul>
          )}

          {(hotels?.suggestions ?? []).length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold text-slate-800">Suggested stays</h3>
              <ul className="mt-2 space-y-2">
                {(hotels?.suggestions ?? []).slice(0, 4).map((hotel) => (
                  <li key={hotel._id}>
                    <Link href={`/hotels/${hotel._id}`} className="text-sm font-medium text-blue-600 hover:text-blue-800">
                      {hotel.name}
                    </Link>
                    <span className="ml-2 text-xs text-slate-500">
                      {hotel.city ?? ''} {hotel.country ? `, ${hotel.country}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div>
          <h2 className="text-lg font-semibold text-slate-900">Linked flights</h2>
          {linkedFlights.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No flight bookings are linked to this itinerary.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {linkedFlights.map((link) => (
                <li key={`${link.type}-${link.bookingId}`} className="rounded-xl border border-slate-200 px-3 py-2">
                  <p className="text-sm font-medium text-slate-800">{link.summary || link.reference}</p>
                  <p className="text-xs text-slate-500">Reference {link.reference}</p>
                </li>
              ))}
            </ul>
          )}

          {(flights?.suggestions ?? []).length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold text-slate-800">Suggested flights</h3>
              <ul className="mt-2 space-y-1">
                {(flights?.suggestions ?? []).slice(0, 4).map((flight) => (
                  <li key={flight._id} className="text-xs text-slate-600">
                    {flight.flightNumber ?? 'Flight'} {flight.departureAirport} to {flight.arrivalAirport}
                    {flight.departureAt ? ` - ${formatDate(flight.departureAt)}` : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
