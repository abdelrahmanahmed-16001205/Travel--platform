import {
  analyticsBookingTotal,
  formatCurrency,
  formatNumber,
  sumValues,
  type Analytics,
} from '@/lib/admin';
import StatCard from './StatCard';

export default function AnalyticsKpis({ data }: { data: Analytics }) {
  const bookings = analyticsBookingTotal(data);
  const flightBookings = sumValues(data.flights.bookingsByStatus);
  const hotelBookings = sumValues(data.hotels.bookingsByStatus);

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Total users"
        value={formatNumber(data.users.total)}
        hint={`${formatNumber(data.users.newInWindow)} new in the last ${data.windowDays} days`}
        icon="👥"
        tone="info"
      />
      <StatCard
        label="Bookings"
        value={formatNumber(bookings)}
        hint={`${formatNumber(flightBookings)} flights · ${formatNumber(hotelBookings)} hotels`}
        icon="🧾"
        tone="info"
      />
      <StatCard
        label="Total revenue"
        value={formatCurrency(data.revenue.total)}
        hint={`${formatCurrency(data.revenue.inWindow)} in the last ${data.windowDays} days`}
        icon="💳"
        tone="success"
      />
      <StatCard
        label="Reviews"
        value={formatNumber(data.reviews.total)}
        hint={`${data.reviews.averageRating || 0} average rating · ${formatNumber(data.reviews.hidden)} hidden`}
        icon="★"
        tone="warning"
      />
    </div>
  );
}
