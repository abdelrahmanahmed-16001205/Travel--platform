'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/admin', label: 'Overview', exact: true },
  { href: '/admin/accounts', label: 'Accounts' },
  { href: '/admin/moderators', label: 'Moderators' },
  { href: '/admin/providers', label: 'Providers' },
  { href: '/admin/bookings', label: 'Bookings' },
  { href: '/admin/audit-logs', label: 'Audit logs' },
  { href: '/admin/analytics', label: 'Analytics' },
  { href: '/admin/reports', label: 'Reports' },
];

export default function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
    >
      <div className="flex min-w-max items-center gap-1">
        {TABS.map((tab) => {
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
