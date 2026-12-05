'use client';
import { useMemo } from 'react';
import { formatCurrency, formatShortDate, type Analytics } from '@/lib/admin';

type TrendPoint = Analytics['trend'][number];
type Metric = 'bookings' | 'revenue';

type Bucket = {
  key: string;
  label: string;
  rangeLabel: string;
  flights: number;
  hotels: number;
  revenue: number;
};

const MAX_BARS = 30;

function buildBuckets(trend: TrendPoint[]): Bucket[] {
  if (trend.length === 0) return [];
  const size = Math.max(1, Math.ceil(trend.length / MAX_BARS));
  const buckets: Bucket[] = [];
  for (let start = 0; start < trend.length; start += size) {
    const slice = trend.slice(start, start + size);
    const first = slice[0]?.date ?? '';
    const last = slice[slice.length - 1]?.date ?? first;
    buckets.push({
      key: first,
      label: formatShortDate(first),
      rangeLabel: first === last ? formatShortDate(first) : `${formatShortDate(first)} – ${formatShortDate(last)}`,
      flights: slice.reduce((total, point) => total + (Number(point.flightBookings) || 0), 0),
      hotels: slice.reduce((total, point) => total + (Number(point.hotelBookings) || 0), 0),
      revenue: slice.reduce((total, point) => total + (Number(point.revenue) || 0), 0),
    });
  }
  return buckets;
}

export default function TrendChart({
  trend,
  metric = 'bookings',
}: {
  trend: TrendPoint[];
  metric?: Metric;
}) {
  const buckets = useMemo(() => buildBuckets(trend), [trend]);
  const max = useMemo(() => {
    const values = buckets.map((bucket) =>
      metric === 'revenue' ? bucket.revenue : bucket.flights + bucket.hotels,
    );
    return Math.max(1, ...values);
  }, [buckets, metric]);

  if (buckets.length === 0) {
    return (
      <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        No activity was recorded in this window.
      </p>
    );
  }

  const labelStep = Math.max(1, Math.ceil(buckets.length / 6));
  const totalBookings = buckets.reduce((sum, bucket) => sum + bucket.flights + bucket.hotels, 0);
  const totalRevenue = buckets.reduce((sum, bucket) => sum + bucket.revenue, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          {metric === 'bookings' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" aria-hidden="true" />
                Flights
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
                Hotels
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" aria-hidden="true" />
              Revenue
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {metric === 'revenue'
            ? `${formatCurrency(totalRevenue)} total`
            : `${totalBookings.toLocaleString('en')} bookings total`}
        </p>
      </div>

      <div
        className="mt-4 flex h-52 items-end gap-1"
        role="img"
        aria-label={
          metric === 'revenue'
            ? 'Revenue over the reporting window'
            : 'Flight and hotel bookings over the reporting window'
        }
      >
        {buckets.map((bucket) => {
          const total = bucket.flights + bucket.hotels;
          const title =
            metric === 'revenue'
              ? `${bucket.rangeLabel}: ${formatCurrency(bucket.revenue)}`
              : `${bucket.rangeLabel}: ${bucket.flights} flight(s), ${bucket.hotels} hotel(s)`;
          return (
            <div
              key={bucket.key}
              className="group flex h-full flex-1 flex-col justify-end"
              title={title}
            >
              {metric === 'revenue' ? (
                <div
                  className="w-full rounded-t-sm bg-blue-500 transition group-hover:bg-blue-600"
                  style={{ height: `${Math.max(1, Math.round((bucket.revenue / max) * 100))}%` }}
                />
              ) : (
                <>
                  <div
                    className="w-full rounded-t-sm bg-blue-500 transition group-hover:bg-blue-600"
                    style={{
                      height: `${Math.round((bucket.flights / max) * 100)}%`,
                      minHeight: bucket.flights > 0 ? 2 : 0,
                    }}
                  />
                  <div
                    className="w-full bg-emerald-500 transition group-hover:bg-emerald-600"
                    style={{
                      height: `${Math.round((bucket.hotels / max) * 100)}%`,
                      minHeight: bucket.hotels > 0 ? 2 : 0,
                    }}
                  />
                </>
              )}
              {total === 0 && metric === 'bookings' && <span className="h-px w-full bg-slate-200" />}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between text-[10px] font-medium text-slate-400">
        {buckets
          .filter((_, index) => index % labelStep === 0)
          .map((bucket) => (
            <span key={`label-${bucket.key}`}>{bucket.label}</span>
          ))}
      </div>
    </div>
  );
}
