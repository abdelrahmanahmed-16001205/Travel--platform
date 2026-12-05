import ProtectedRoute from '@/components/ProtectedRoute';
import AdminNav from '@/components/admin/AdminNav';
import Badge from '@/components/admin/Badge';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute roles={['admin']}>
      <div className="animate-fade-in space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
              Administration
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Admin dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage accounts, providers, bookings, moderation and platform activity.
            </p>
          </div>
          <Badge tone="info">Admin-only area</Badge>
        </header>
        <AdminNav />
        {children}
      </div>
    </ProtectedRoute>
  );
}
