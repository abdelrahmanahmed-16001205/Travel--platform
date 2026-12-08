'use client';
import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { api, errorMessage } from '@/lib/api';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <Notifications />
    </ProtectedRoute>
  );
}
function Notifications() {
  const [d, setD] = useState<any>();
  const [e, setE] = useState('');
  const load = () =>
    void api<any>('/notifications')
      .then(setD)
      .catch((x) => setE(errorMessage(x)));
  useEffect(load, []);
  if (e) return <ErrorBox message={e} />;
  if (!d) return <Loading />;
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm font-semibold text-blue-600">YOUR UPDATES</p>
          <h1 className="text-3xl font-bold">Notifications</h1>
        </div>
        {d.unreadCount > 0 && (
          <button
            onClick={async () => {
              await api('/notifications/read-all', { method: 'PATCH' });
              load();
            }}
            className="text-sm font-semibold text-blue-600"
          >
            Mark all read
          </button>
        )}
      </div>
      {d.items?.length ? (
        <div className="space-y-3">
          {d.items.map((n: any) => (
            <button
              key={n._id}
              onClick={async () => {
                if (!n.read) {
                  await api(`/notifications/${n._id}/read`, { method: 'PATCH' });
                  load();
                }
              }}
              className={`w-full rounded-2xl border p-5 text-left shadow-sm ${n.read ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50'}`}
            >
              <div className="flex justify-between gap-3">
                <b>{n.title || 'Travel Platform'}</b>
                <span className="text-xs text-slate-400">
                  {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{n.message || n.body || 'You have a new notification.'}</p>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState text="You are all caught up." />
      )}
    </section>
  );
}
