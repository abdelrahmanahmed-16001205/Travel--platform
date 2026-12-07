
'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import { api, API_BASE, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type Airline = {
  _id: string;
  name: string;
  code: string;
  logoUrl?: string;
  active: boolean;
  baggagePolicy?: {
    freeBags: number;
    bagWeightKg: number;
    extraBagPrice: number;
    maxExtraBags: number;
    notes?: string;
  };
  cancellationPolicy?: {
    daysBefore: number;
    refundPercent: number;
  }[];
};

type Flight = {
  _id: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureAt: string;
  arrivalAt: string;
  status: string;
  cabins: {
    _id?: string;
    category: string;
    seats: number;
    bookedSeats: number;
    heldSeats: number;
    price: number;
    freeBags: number;
    bagWeightKg: number;
  }[];
};

type Booking = {
  _id?: string;
  reference?: string;
  status?: string;
  cabin?: string;
  userId?: { name?: string; email?: string };
};

const input = 'mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm';

function DashboardContent() {
  const { user } = useAuth();
  const airlineId = user?.assignedProviderId ?? '';

  const [airline, setAirline] = useState<Airline | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [selectedFlight, setSelectedFlight] = useState<Flight | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [airlineForm, setAirlineForm] = useState({
    name: '', code: '', logoUrl: '',
  });

  const [baggage, setBaggage] = useState({
    freeBags: 1, bagWeightKg: 23, extraBagPrice: 0,
    maxExtraBags: 2, notes: '',
  });

  const [policyText, setPolicyText] = useState('30:100,7:50,0:0');

  const [flightForm, setFlightForm] = useState({
    flightNumber: '',
    departureAirport: '',
    arrivalAirport: '',
    departureAt: '',
    arrivalAt: '',
  });

  const [cabinForm, setCabinForm] = useState({
    category: 'Economy',
    seats: 100,
    price: 100,
    freeBags: 1,
    bagWeightKg: 23,
  });

  async function loadDashboard() {
    if (!airlineId) {
      setError('No airline is assigned to this moderator account.');
      setLoading(false);
      return;
    }

    try {
      const [a, f] = await Promise.all([
        api<Airline>(`/airlines/${airlineId}`),
        api<Flight[]>('/flights?mine=true').catch(() => [] as Flight[]),
      ]);

      setAirline(a);
      setAirlineForm({
        name: a.name ?? '',
        code: a.code ?? '',
        logoUrl: a.logoUrl ?? '',
      });

      if (a.baggagePolicy) {
        setBaggage({
          freeBags: a.baggagePolicy.freeBags,
          bagWeightKg: a.baggagePolicy.bagWeightKg,
          extraBagPrice: a.baggagePolicy.extraBagPrice,
          maxExtraBags: a.baggagePolicy.maxExtraBags,
          notes: a.baggagePolicy.notes ?? '',
        });
      }

      setFlights(Array.isArray(f) ? f : []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadDashboard);
    // loadDashboard is intentionally re-run only when the airline changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airlineId]);

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError('');
    setSuccess('');

    try {
      await action();
      setSuccess(message);
      await loadDashboard();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveAirline() {
    await run(
      () => api(`/airlines/${airlineId}`, {
        method: 'PATCH',
        body: JSON.stringify(airlineForm),
      }),
      'Airline information saved.'
    );
  }

  async function saveBaggage() {
    await run(
      () => api(`/airlines/${airlineId}/baggage-policy`, {
        method: 'PUT',
        body: JSON.stringify(baggage),
      }),
      'Baggage policy saved.'
    );
  }

  async function saveCancellation() {
    const tiers = policyText.split(',').map((part) => {
      const [daysBefore, refundPercent] = part.split(':').map(Number);
      return { daysBefore, refundPercent };
    });

    await run(
      () => api(`/airlines/${airlineId}/cancellation-policy`, {
        method: 'PUT',
        body: JSON.stringify({ tiers }),
      }),
      'Cancellation policy saved.'
    );
  }

  async function createFlight() {
    await run(
      () => api('/flights', {
        method: 'POST',
        body: JSON.stringify({
          ...flightForm,
          cabins: [{
            ...cabinForm,
            bookedSeats: 0,
            heldSeats: 0,
          }],
        }),
      }),
      'Flight created.'
    );
  }

  async function cancelFlight(id: string) {
    if (!window.confirm('Are you sure you want to cancel this flight?')) return;

    await run(
      () => api(`/flights/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      }),
      'Flight cancelled.'
    );
  }

  async function openBookings(flight: Flight) {
    setSelectedFlight(flight);
    setTab('bookings');
    setError('');

    try {
      const data = await api<{ items: Booking[] }>(
        `/flights/${flight._id}/bookings?page=1`
      );
      setBookings(data.items ?? []);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function downloadCsv(flightId: string) {
    try {
      const response = await fetch(
        `${API_BASE}/flights/${flightId}/passengers.csv`,
        { credentials: 'include' }
      );

      if (!response.ok) throw new Error('Could not download passenger CSV.');

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flight-${flightId}-passengers.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (loading) return <Loading text="Loading airline dashboard..." />;

  const tabs = [
    ['overview', 'Overview'],
    ['airline', 'Airline information'],
    ['baggage', 'Baggage policy'],
    ['cancellation', 'Cancellation policy'],
    ['create', 'Create flight'],
    ['flights', 'Manage flights'],
  ];

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-10">
      <header>
        <p className="text-sm font-semibold uppercase text-blue-600">Management</p>
        <h1 className="mt-2 text-3xl font-bold">Airline Moderator Dashboard</h1>
        <p className="mt-2 text-sm text-slate-500">
          Manage your airline, policies, flights and passengers.
        </p>
      </header>

      <ErrorBox message={error} />
      <SuccessBox message={success} />

      {!airline && (
        <p className="rounded-xl border bg-white p-5">
          Your airline could not be loaded. Check that your moderator account
          has an assigned airline.
        </p>
      )}

      <nav className="flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === id ? 'bg-blue-600 text-white' : 'border bg-white'
            }`}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border bg-white p-5">
            <p className="text-sm text-slate-500">Airline</p>
            <p className="mt-2 text-xl font-bold">{airline?.name ?? '—'}</p>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <p className="text-sm text-slate-500">Total flights loaded</p>
            <p className="mt-2 text-3xl font-bold">{flights.length}</p>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <p className="text-sm text-slate-500">Airline status</p>
            <p className="mt-2 text-xl font-bold">
              {airline?.active ? 'Active' : 'Inactive'}
            </p>
          </div>
        </section>
      )}

      {tab === 'airline' && (
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-bold">Airline information</h2>
          <label className="block text-sm">Airline name
            <input className={input} value={airlineForm.name}
              onChange={(e) => setAirlineForm({ ...airlineForm, name: e.target.value })} />
          </label>
          <label className="block text-sm">Airline code
            <input className={input} value={airlineForm.code}
              onChange={(e) => setAirlineForm({ ...airlineForm, code: e.target.value })} />
          </label>
          <label className="block text-sm">Logo URL
            <input className={input} value={airlineForm.logoUrl}
              onChange={(e) => setAirlineForm({ ...airlineForm, logoUrl: e.target.value })} />
          </label>
          <button disabled={busy} onClick={() => void saveAirline()}
            className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white disabled:opacity-50">
            Save airline
          </button>
        </section>
      )}

      {tab === 'baggage' && (
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-bold">Baggage policy</h2>
          {([
            ['freeBags', 'Free bags'],
            ['bagWeightKg', 'Weight per bag (kg)'],
            ['extraBagPrice', 'Extra bag price'],
            ['maxExtraBags', 'Maximum extra bags'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block text-sm">{label}
              <input className={input} type="number" min="0"
                value={baggage[key]}
                onChange={(e) => setBaggage({
                  ...baggage, [key]: Number(e.target.value),
                })} />
            </label>
          ))}
          <label className="block text-sm">Notes
            <textarea className={input} value={baggage.notes}
              onChange={(e) => setBaggage({ ...baggage, notes: e.target.value })} />
          </label>
          <button disabled={busy} onClick={() => void saveBaggage()}
            className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white">
            Save baggage policy
          </button>
        </section>
      )}

      {tab === 'cancellation' && (
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-bold">Cancellation policy</h2>
          <p className="text-sm text-slate-500">
            Enter comma-separated days-before:refund-percent tiers.
            Example: 30:100,7:50,0:0
          </p>
          <textarea className={input} rows={4} value={policyText}
            onChange={(e) => setPolicyText(e.target.value)} />
          <button disabled={busy} onClick={() => void saveCancellation()}
            className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white">
            Save cancellation policy
          </button>
        </section>
      )}

      {tab === 'create' && (
        <section className="space-y-4 rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-bold">Create flight</h2>

          {([
            ['flightNumber', 'Flight number'],
            ['departureAirport', 'Departure airport code'],
            ['arrivalAirport', 'Arrival airport code'],
            ['departureAt', 'Departure date and time'],
            ['arrivalAt', 'Arrival date and time'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block text-sm">{label}
              <input className={input}
                type={key.endsWith('At') ? 'datetime-local' : 'text'}
                value={flightForm[key]}
                onChange={(e) => setFlightForm({
                  ...flightForm, [key]: e.target.value,
                })} />
            </label>
          ))}

          <h3 className="pt-3 font-semibold">Initial cabin</h3>
          <label className="block text-sm">Cabin category
            <select className={input} value={cabinForm.category}
              onChange={(e) => setCabinForm({
                ...cabinForm, category: e.target.value,
              })}>
              {['Economy', 'Premium Economy', 'Business', 'First'].map((c) =>
                <option key={c}>{c}</option>
              )}
            </select>
          </label>

          {([
            ['seats', 'Total seats'],
            ['price', 'Price'],
            ['freeBags', 'Free bags'],
            ['bagWeightKg', 'Bag weight (kg)'],
          ] as const).map(([key, label]) => (
            <label key={key} className="block text-sm">{label}
              <input className={input} type="number" min="0"
                value={cabinForm[key]}
                onChange={(e) => setCabinForm({
                  ...cabinForm, [key]: Number(e.target.value),
                })} />
            </label>
          ))}

          <button disabled={busy} onClick={() => void createFlight()}
            className="rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white">
            Create flight
          </button>
        </section>
      )}

      {tab === 'flights' && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Manage flights</h2>
          {flights.length === 0 ? (
            <p className="rounded-xl border bg-white p-6">No flights loaded.</p>
          ) : flights.map((flight) => (
            <article key={flight._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-5">
              <div>
                <h3 className="font-bold">{flight.flightNumber}</h3>
                <p className="text-sm text-slate-500">
                  {flight.departureAirport} → {flight.arrivalAirport}
                </p>
                <p className="text-xs text-slate-500">
                  {new Date(flight.departureAt).toLocaleString()} · {flight.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => void openBookings(flight)}
                  className="rounded-xl border px-3 py-2 text-sm">
                  Bookings
                </button>
                <button onClick={() => void downloadCsv(flight._id)}
                  className="rounded-xl border px-3 py-2 text-sm">
                  Export CSV
                </button>
                {flight.status === 'Scheduled' && (
                  <button onClick={() => void cancelFlight(flight._id)}
                    className="rounded-xl bg-red-600 px-3 py-2 text-sm text-white">
                    Cancel flight
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {tab === 'bookings' && selectedFlight && (
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-xl font-bold">
            Passengers — {selectedFlight.flightNumber}
          </h2>
          {bookings.length === 0 ? (
            <p className="mt-4 text-slate-500">No bookings found.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="p-2">Reference</th>
                    <th className="p-2">Passenger</th>
                    <th className="p-2">Email</th>
                    <th className="p-2">Cabin</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking, index) => (
                    <tr key={booking._id ?? index} className="border-b">
                      <td className="p-2">{booking.reference ?? '—'}</td>
                      <td className="p-2">{booking.userId?.name ?? '—'}</td>
                      <td className="p-2">{booking.userId?.email ?? '—'}</td>
                      <td className="p-2">{booking.cabin ?? '—'}</td>
                      <td className="p-2">{booking.status ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default function AirlineModeratorPage() {
  return (
    <ProtectedRoute roles={['airline_moderator', 'admin']}>
      <DashboardContent />
    </ProtectedRoute>
  );
}
