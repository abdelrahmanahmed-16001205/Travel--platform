'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { cityName } from '@/lib/itinerary';
import {
  BOOKING_STATUSES,
  ROLE_OPTIONS,
  ACCOUNT_STATUS_OPTIONS,
  accountStatusLabel,
  adminCard,
  adminHint,
  adminLabel,
  adminPanel,
  adminSecondaryButton,
  adminSelect,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  analyticsBookingTotal,
  formatCurrency,
  formatNumber,
  orderedEntries,
  roleLabel,
  roleTone,
  statusTone,
  sumValues,
  titleCase,
  type Analytics,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import Badge from '@/components/admin/Badge';
import BreakdownBar from '@/components/admin/BreakdownBar';
import StatCard from '@/components/admin/StatCard';
import AnalyticsKpis from '@/components/admin/AnalyticsKpis';
import TrendChart from '@/components/admin/TrendChart';

const WINDOWS = [7, 30, 90, 365];

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (windowDays: number) => {
    setLoading(true);
    setError('');
    try {
      setData(await api<Analytics>(`/admin/analytics?days=${windowDays}`));
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(30));
  }, [load]);

  const changeWindow = (nextDays: number) => {
    setDays(nextDays);
    void load(nextDays);
  };

  const flightBookings = sumValues(data?.flights.bookingsByStatus);
  const hotelBookings = sumValues(data?.hotels.bookingsByStatus);
  const bookingTotal = analyticsBookingTotal(data);
  const revenueMax = Math.max(1, data?.revenue.total ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Platform analytics</h2>
          <p className="mt-1 text-sm text-slate-500">
            {data
              ? `A ${data.windowDays}-day window, generated ${new Date(data.generatedAt).toLocaleString(
                  'en',
                  {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  },
                )}.`
              : 'Users, bookings, revenue and provider performance across the platform.'}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className={adminLabel}>Reporting window</span>
            <select
              value={days}
              onChange={(event) => changeWindow(Number(event.target.value))}
              className={adminSelect}
              disabled={loading}
            >
              {WINDOWS.map((window) => (
                <option key={window} value={window}>
                  Last {window} days
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void load(days)}
            disabled={loading}
            className={adminSecondaryButton}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="space-y-3">
          <ErrorBox message={error} />
          <button type="button" onClick={() => void load(days)} className={adminSecondaryButton}>
            Try again
          </button>
        </div>
      )}

      {loading && !data ? (
        <Loading text="Loading platform analytics..." />
      ) : data ? (
        <>
          <AnalyticsKpis data={data} />

          <div className={`grid gap-6 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            <section className={`${adminCard} lg:col-span-2`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Booking volume</h3>
                  <p className={adminHint}>
                    Flight and hotel bookings per day across the reporting window.
                  </p>
                </div>
                <Badge tone="info">
                  {formatNumber(bookingTotal)} bookings
                </Badge>
              </div>
              <div className="mt-4">
                <TrendChart trend={data.trend} metric="bookings" />
              </div>
            </section>

            <section className={adminCard}>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Revenue</h3>
                <p className={adminHint}>Confirmed and completed bookings only.</p>
              </div>
              <div className="mt-4 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  In this window
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {formatCurrency(data.revenue.inWindow)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatCurrency(data.revenue.total)} all time
                </p>
              </div>
              <div className="mt-4 space-y-4">
                <BreakdownBar
                  label={`Flights · ${formatCurrency(data.revenue.byType.flights)}`}
                  value={data.revenue.byType.flights}
                  max={revenueMax}
                  tone="info"
                />
                <BreakdownBar
                  label={`Hotels · ${formatCurrency(data.revenue.byType.hotels)}`}
                  value={data.revenue.byType.hotels}
                  max={revenueMax}
                  tone="success"
                />
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Revenue trend
                </p>
                <div className="mt-3">
                  <TrendChart trend={data.trend} metric="revenue" />
                </div>
              </div>
            </section>
          </div>

          <div className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-4 ${loading ? 'opacity-60' : ''}`}>
            <StatCard
              label="Flight bookings"
              value={formatNumber(flightBookings)}
              hint={`${formatCurrency(data.flights.revenue)} lifetime revenue`}
              icon="✈"
              tone="info"
            />
            <StatCard
              label="Hotel bookings"
              value={formatNumber(hotelBookings)}
              hint={`${formatCurrency(data.hotels.revenue)} lifetime revenue`}
              icon="🏨"
              tone="success"
            />
            <StatCard
              label="Itineraries"
              value={formatNumber(data.itineraries.total)}
              hint={`${formatNumber(data.itineraries.public)} shared publicly`}
              icon="🗺"
              tone="warning"
            />
            <StatCard
              label="Favourites"
              value={formatNumber(data.favourites.total)}
              hint={`${formatNumber(data.favourites.byType.flight ?? 0)} flights · ${formatNumber(
                data.favourites.byType.hotel ?? 0,
              )} hotels`}
              icon="❤"
              tone="error"
            />
          </div>

          <div className={`grid gap-6 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            <section className={adminCard}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Users</h3>
                  <p className={adminHint}>
                    {formatNumber(data.users.total)} total ·{' '}
                    {formatNumber(data.users.newInWindow)} new in window
                  </p>
                </div>
                <Badge tone="info">Accounts</Badge>
              </div>
              <div className="mt-4 space-y-3">
                {orderedEntries(
                  data.users.byRole,
                  ROLE_OPTIONS.map((role) => role.value),
                ).map((entry) => (
                  <BreakdownBar
                    key={entry.label}
                    label={roleLabel(entry.label)}
                    value={entry.value}
                    max={Math.max(1, data.users.total)}
                    tone={roleTone(entry.label)}
                  />
                ))}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  By status
                </p>
                <div className="mt-3 space-y-3">
                  {orderedEntries(
                    data.users.byStatus,
                    ACCOUNT_STATUS_OPTIONS.map((status) => status.value),
                  ).map((entry) => (
                    <BreakdownBar
                      key={entry.label}
                      label={accountStatusLabel(entry.label)}
                      value={entry.value}
                      max={Math.max(1, data.users.total)}
                      tone={statusTone(entry.label)}
                    />
                  ))}
                </div>
              </div>
            </section>

            <section className={adminCard}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Flight bookings</h3>
                  <p className={adminHint}>{formatNumber(flightBookings)} bookings by status</p>
                </div>
                <Badge tone="info">Flights</Badge>
              </div>
              <div className="mt-4 space-y-3">
                {orderedEntries(data.flights.bookingsByStatus, BOOKING_STATUSES).length === 0 ? (
                  <p className="text-sm text-slate-500">No flight bookings yet.</p>
                ) : (
                  orderedEntries(data.flights.bookingsByStatus, BOOKING_STATUSES).map((entry) => (
                    <BreakdownBar
                      key={entry.label}
                      label={titleCase(entry.label)}
                      value={entry.value}
                      max={Math.max(1, flightBookings)}
                      tone={statusTone(entry.label)}
                    />
                  ))
                )}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Lifetime revenue</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(data.flights.revenue)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-slate-500">In window</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(data.flights.revenueInWindow)}
                  </span>
                </div>
              </div>
            </section>

            <section className={adminCard}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Hotel bookings</h3>
                  <p className={adminHint}>{formatNumber(hotelBookings)} bookings by status</p>
                </div>
                <Badge tone="success">Hotels</Badge>
              </div>
              <div className="mt-4 space-y-3">
                {orderedEntries(data.hotels.bookingsByStatus, BOOKING_STATUSES).length === 0 ? (
                  <p className="text-sm text-slate-500">No hotel bookings yet.</p>
                ) : (
                  orderedEntries(data.hotels.bookingsByStatus, BOOKING_STATUSES).map((entry) => (
                    <BreakdownBar
                      key={entry.label}
                      label={titleCase(entry.label)}
                      value={entry.value}
                      max={Math.max(1, hotelBookings)}
                      tone={statusTone(entry.label)}
                    />
                  ))
                )}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Lifetime revenue</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(data.hotels.revenue)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-slate-500">In window</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(data.hotels.revenueInWindow)}
                  </span>
                </div>
              </div>
            </section>
          </div>

          <div className={`grid gap-6 lg:grid-cols-2 ${loading ? 'opacity-60' : ''}`}>
            <section className={adminPanel}>
              <div className="border-b border-slate-100 px-4 py-4">
                <h3 className="text-base font-semibold text-slate-900">Top hotels</h3>
                <p className={adminHint}>Ranked by revenue from confirmed and completed stays.</p>
              </div>
              {data.topHotels.length === 0 ? (
                <div className="p-5">
                  <EmptyState text="No hotel revenue has been recorded yet." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] border-collapse">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className={adminTableHead}>Hotel</th>
                        <th className={adminTableHead}>Bookings</th>
                        <th className={`${adminTableHead} text-right`}>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topHotels.map((hotel) => (
                        <tr key={hotel.hotelId ?? hotel.name} className={adminTableRow}>
                          <td className={adminTableCell}>
                            <p className="font-semibold text-slate-900">
                              {hotel.name || 'Unnamed hotel'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {hotel.city ? cityName(hotel.city) : '—'}
                            </p>
                          </td>
                          <td className={adminTableCell}>{formatNumber(hotel.bookings)}</td>
                          <td className={`${adminTableCell} text-right`}>
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(hotel.revenue)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={adminPanel}>
              <div className="border-b border-slate-100 px-4 py-4">
                <h3 className="text-base font-semibold text-slate-900">Top airlines</h3>
                <p className={adminHint}>Ranked by revenue from confirmed and completed flights.</p>
              </div>
              {data.topAirlines.length === 0 ? (
                <div className="p-5">
                  <EmptyState text="No airline revenue has been recorded yet." />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] border-collapse">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className={adminTableHead}>Airline</th>
                        <th className={adminTableHead}>Bookings</th>
                        <th className={`${adminTableHead} text-right`}>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topAirlines.map((airline) => (
                        <tr key={airline.airlineId ?? airline.name} className={adminTableRow}>
                          <td className={adminTableCell}>
                            <p className="font-semibold text-slate-900">
                              {airline.name || 'Unnamed airline'}
                            </p>
                            {airline.code && (
                              <p className="text-xs text-slate-500">{airline.code}</p>
                            )}
                          </td>
                          <td className={adminTableCell}>{formatNumber(airline.bookings)}</td>
                          <td className={`${adminTableCell} text-right`}>
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(airline.revenue)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section className={adminCard}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Community and content</h3>
                <p className={adminHint}>Reviews, posts and saved items across the platform.</p>
              </div>
            </div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Reviews
                </dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">
                  {formatNumber(data.reviews.total)}
                </dd>
                <p className="mt-1 text-xs text-slate-500">
                  {data.reviews.averageRating || 0} average · {formatNumber(data.reviews.hidden)}{' '}
                  hidden
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Posts
                </dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">
                  {formatNumber(sumValues(data.posts.byStatus))}
                </dd>
                <p className="mt-1 text-xs text-slate-500">
                  {formatNumber(data.posts.likes)} likes · {formatNumber(data.posts.comments)}{' '}
                  comments
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Itineraries
                </dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">
                  {formatNumber(data.itineraries.total)}
                </dd>
                <p className="mt-1 text-xs text-slate-500">
                  {formatNumber(data.itineraries.public)} public
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Favourites
                </dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">
                  {formatNumber(data.favourites.total)}
                </dd>
                <p className="mt-1 text-xs text-slate-500">
                  {formatNumber(data.favourites.byType.flight ?? 0)} flights ·{' '}
                  {formatNumber(data.favourites.byType.hotel ?? 0)} hotels
                </p>
              </div>
            </dl>
            {Object.keys(data.posts.byStatus).length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Posts by status
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(data.posts.byStatus).map(([status, count]) => (
                    <Badge key={status} tone="neutral">
                      {titleCase(status)}: {formatNumber(count)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
