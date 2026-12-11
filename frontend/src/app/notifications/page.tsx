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
  const [page, setPage] = useState(1);
  const [e, setE] = useState('');
  const load = (targetPage = page) =>
    void api<any>(`/notifications?page=${targetPage}`)
      .then(setD)
      .catch((x) => setE(errorMessage(x)));
  useEffect(() => {
    load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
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
      {(d.total ?? 0) > (d.pageSize ?? 10) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-medium text-slate-500">
            Page {page} of {Math.max(1, Math.ceil((d.total ?? 0) / (d.pageSize ?? 10)))}
          </span>
          <button
            type="button"
            disabled={page >= Math.ceil((d.total ?? 0) / (d.pageSize ?? 10))}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
