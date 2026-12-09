'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { cityName, countryName } from '@/lib/itinerary';
import {
  BOOKING_STATUSES,
  adminCard,
  adminHint,
  adminLabel,
  adminPanel,
  adminPrimaryButton,
  adminSecondaryButton,
  adminSelect,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  displayPerson,
  formatCurrency,
  formatDateRange,
  formatDateTime,
  statusTone,
  type AdminBooking,
  type AdminBookingPage,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import Badge from '@/components/admin/Badge';
import Pagination from '@/components/admin/Pagination';

type BookingType = 'all' | 'flight' | 'hotel';
type Filters = { type: BookingType; status: string };

const EMPTY_FILTERS: Filters = { type: 'all', status: '' };
const EMPTY_PAGE: AdminBookingPage = {
  items: [],
  page: 1,
  pageSize: 10,
  total: 0,
  breakdown: { flights: 0, hotels: 0 },
};

export default function AdminBookingsPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminBookingPage>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (targetPage: number, nextFilters: Filters) => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        page: String(Math.max(1, targetPage)),
        limit: '10',
        type: nextFilters.type,
      });
      if (nextFilters.status) query.set('status', nextFilters.status);
      const result = await api<AdminBookingPage>(`/admin/bookings?${query.toString()}`);
      setData(result);
      setPage(result.page);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(1, EMPTY_FILTERS));
  }, [load]);

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    void load(1, filters);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    void load(1, EMPTY_FILTERS);
  };

  const changePage = (nextPage: number) => {
    void load(nextPage, filters);
  };

  return (
    <div className="space-y-6">
      <ErrorBox message={error} />

      <form onSubmit={applyFilters} className={adminCard}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Filter bookings</h2>
            <p className="mt-1 text-sm text-slate-500">
              Every flight and hotel booking on the platform, newest first.
            </p>
          </div>
          {loading && data.items.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Refreshing…</span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1.5">
            <span className={adminLabel}>Booking type</span>
            <select
              value={filters.type}
              onChange={(event) =>
                setFilters((current) => ({ ...current, type: event.target.value as BookingType }))
              }
              className={adminSelect}
            >
              <option value="all">All bookings</option>
              <option value="flight">Flights</option>
              <option value="hotel">Hotels</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={adminLabel}>Status</span>
            <select
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
              className={adminSelect}
            >
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2 sm:col-span-2">
            <button type="submit" disabled={loading} className={adminPrimaryButton}>
              Apply filters
            </button>
            <button
              type="button"
              onClick={resetFilters}
              disabled={loading}
              className={adminSecondaryButton}
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      <section className={adminPanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">All bookings</h2>
            <p className={adminHint}>
              {data.total.toLocaleString('en')} booking{data.total === 1 ? '' : 's'}
              {data.breakdown
                ? ` · ${data.breakdown.flights ?? 0} flights · ${data.breakdown.hotels ?? 0} hotels`
                : ''}
            </p>
          </div>
          {loading && data.items.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Updating list…</span>
          )}
        </div>

        {loading && data.items.length === 0 ? (
          <Loading text="Loading bookings..." />
        ) : data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState text="No bookings match these filters." />
          </div>
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
              <table className="w-full min-w-[1000px] border-collapse">
                <thead className="bg-slate-50">
                  <tr>
                    <th className={adminTableHead}>Booking</th>
                    <th className={adminTableHead}>Type</th>
                    <th className={adminTableHead}>Customer</th>
                    <th className={adminTableHead}>Provider / route</th>
                    <th className={adminTableHead}>Dates</th>
                    <th className={adminTableHead}>Total</th>
                    <th className={adminTableHead}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((booking) => (
                    <BookingRow key={booking._id} booking={booking} />
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={data.pageSize || 10}
              total={data.total}
              onPageChange={changePage}
              disabled={loading}
            />
          </>
        )}
      </section>
    </div>
  );
}

function BookingRow({ booking }: { booking: AdminBooking }) {
  const customer = displayPerson(booking.userId);
  const isFlight = booking.type === 'flight';

  const flight =
    isFlight && booking.flightId && typeof booking.flightId === 'object'
      ? booking.flightId
      : null;
  const hotel =
    !isFlight && booking.hotelId && typeof booking.hotelId === 'object' ? booking.hotelId : null;

  const providerTitle = isFlight ? flight?.flightNumber || 'Flight' : hotel?.name || 'Hotel';
  const providerDetail = isFlight
    ? flight?.departureAirport && flight?.arrivalAirport
      ? `${flight.departureAirport} → ${flight.arrivalAirport}`
      : 'Route unavailable'
    : [cityName(hotel?.city ?? ''), countryName(hotel?.country ?? '')].filter(Boolean).join(', ') ||
      'Location unavailable';

  const dates = isFlight
    ? formatDateTime(flight?.departureAt)
    : formatDateRange(booking.checkIn, booking.checkOut);

  return (
    <tr className={adminTableRow}>
      <td className={adminTableCell}>
        <p className="font-mono text-sm font-semibold text-slate-900">{booking.reference}</p>
        <p className="mt-0.5 text-xs text-slate-400">
          {booking.createdAt ? formatDateTime(booking.createdAt) : '—'}
        </p>
      </td>
      <td className={adminTableCell}>
        <Badge tone={isFlight ? 'info' : 'success'}>{isFlight ? 'Flight' : 'Hotel'}</Badge>
      </td>
      <td className={adminTableCell}>
        <p className="font-medium text-slate-900">{customer.name}</p>
        {customer.email && <p className="text-xs text-slate-500">{customer.email}</p>}
      </td>
      <td className={adminTableCell}>
        <p className="font-medium text-slate-900">{providerTitle}</p>
        <p className="text-xs text-slate-500">{providerDetail}</p>
        {isFlight && booking.cabin && (
          <p className="text-xs text-slate-400">
            {booking.cabin}
            {booking.seats ? ` · ${booking.seats} seat${booking.seats === 1 ? '' : 's'}` : ''}
          </p>
        )}
      </td>
      <td className={adminTableCell}>{dates}</td>
      <td className={adminTableCell}>
        <span className="font-semibold text-slate-900">{formatCurrency(booking.total)}</span>
      </td>
      <td className={adminTableCell}>
        <Badge tone={statusTone(booking.status)}>{booking.status || 'Unknown'}</Badge>
      </td>
    </tr>
  );
}
