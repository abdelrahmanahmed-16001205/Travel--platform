'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import {
  adminCard,
  adminSecondaryButton,
  analyticsBookingTotal,
  formatCurrency,
  formatNumber,
  type Analytics,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import AnalyticsKpis from '@/components/admin/AnalyticsKpis';
import BreakdownBar from '@/components/admin/BreakdownBar';

const QUICK_LINKS = [
  {
    href: '/admin/accounts',
    title: 'Accounts',
    description: 'Search travelers, moderators and admins. Suspend, reactivate or reset passwords.',
    icon: '👤',
  },
  {
    href: '/admin/moderators',
    title: 'Moderators',
    description: 'Create airline and hotel moderator accounts and assign providers.',
    icon: '🛡️',
  },
  {
    href: '/admin/providers',
    title: 'Providers',
    description: 'Deactivate or reactivate airlines and hotels, including by provider ID.',
    icon: '🏨',
  },
  {
    href: '/admin/bookings',
    title: 'Bookings',
    description: 'Inspect every flight and hotel booking with filters and pagination.',
    icon: '🧾',
  },
  {
    href: '/admin/audit-logs',
    title: 'Audit logs',
    description: 'Review every sensitive administrator action with formatted details.',
    icon: '📋',
  },
  {
    href: '/admin/reports',
    title: 'Content reports',
    description: 'Dismiss, hide or delete reported community content.',
    icon: '🚩',
  },
];

export default function AdminOverviewPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api<Analytics>('/admin/analytics?days=30'));
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const bookings = analyticsBookingTotal(data);
  const revenueTotal = Math.max(1, data?.revenue.total ?? 0);
  const flightShare = Math.round(((data?.revenue.byType.flights ?? 0) / revenueTotal) * 100);
  const hotelShare = Math.max(0, 100 - flightShare);

  return (
    <div className="space-y-6">
      {error && (
        <div className="space-y-3">
          <ErrorBox message={error} />
          <button type="button" onClick={() => void load()} className={adminSecondaryButton}>
            Try again
          </button>
        </div>
      )}

      {loading && !data ? (
        <Loading text="Loading platform overview..." />
      ) : data ? (
        <>
          <AnalyticsKpis data={data} />

          <div className="grid gap-6 lg:grid-cols-3">
            <section className={`${adminCard} lg:col-span-2`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Platform snapshot</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Live totals for the last {data.windowDays} days, generated{' '}
                    {new Date(data.generatedAt).toLocaleString('en', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    .
                  </p>
                </div>
                <Link href="/admin/analytics" className={adminSecondaryButton}>
                  Open analytics
                </Link>
              </div>

              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Bookings
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-slate-900">{formatNumber(bookings)}</dd>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatNumber(data.flights.bookingsByStatus.Confirmed ?? 0)} confirmed flights ·{' '}
                    {formatNumber(data.hotels.bookingsByStatus.Confirmed ?? 0)} confirmed hotels
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Revenue in window
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-slate-900">
                    {formatCurrency(data.revenue.inWindow)}
                  </dd>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatCurrency(data.revenue.total)} all time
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
                    {formatNumber(data.itineraries.public)} shared publicly
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Community
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-slate-900">
                    {formatNumber(data.posts.likes + data.posts.comments)}
                  </dd>
                  <p className="mt-1 text-xs text-slate-500">post likes and comments</p>
                </div>
              </dl>
            </section>

            <section className={adminCard}>
              <h2 className="text-lg font-semibold text-slate-900">Revenue split</h2>
              <p className="mt-1 text-sm text-slate-500">Confirmed and completed bookings only.</p>
              <div className="mt-5 space-y-4">
                <BreakdownBar
                  label={`Flights · ${flightShare}%`}
                  value={data.revenue.byType.flights}
                  max={revenueTotal}
                  tone="info"
                  suffix=""
                />
                <BreakdownBar
                  label={`Hotels · ${hotelShare}%`}
                  value={data.revenue.byType.hotels}
                  max={revenueTotal}
                  tone="success"
                />
              </div>
              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                <p className="text-xs text-slate-500">Combined revenue</p>
                <p className="mt-0.5 text-lg font-bold text-slate-900">
                  {formatCurrency(data.revenue.total)}
                </p>
              </div>
            </section>
          </div>
        </>
      ) : null}

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Jump to a section</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-lg">
                {link.icon}
              </span>
              <h3 className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-blue-700">
                {link.title}
              </h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">{link.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
