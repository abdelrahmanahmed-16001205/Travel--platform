'use client';

import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';

const sections = [
  {
    href: '/bookings/flights',
    title: 'Flight bookings',
    description: 'E-tickets, seat selection, same-route flight changes and refund quotes.',
    action: 'View flight bookings',
  },
  {
    href: '/bookings/hotels',
    title: 'Hotel bookings',
    description: 'Upcoming and past stays, cancellation refunds and hotel reviews.',
    action: 'View hotel bookings',
  },
];

function BookingsHub() {
  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Your trips</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">My bookings</h1>
        <p className="text-sm text-slate-500">Manage every flight and hotel reservation in one place.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-blue-300 hover:shadow-md"
          >
            <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
            <p className="mt-2 text-sm text-slate-500">{section.description}</p>
            <span className="mt-4 inline-block text-sm font-semibold text-blue-600 transition group-hover:text-blue-800">
              {section.action} →
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/flights"
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Browse flights
        </Link>
        <Link
          href="/hotels"
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Browse hotels
        </Link>
      </div>
    </div>
  );
}

export default function BookingsPage() {
  return (
    <ProtectedRoute>
      <BookingsHub />
    </ProtectedRoute>
  );
}
