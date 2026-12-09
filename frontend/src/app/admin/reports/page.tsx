'use client';
import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { api, errorMessage } from '@/lib/api';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
export default function ReportsPage() {
  return (
    <ProtectedRoute roles={['admin']}>
      <Reports />
    </ProtectedRoute>
  );
}
function Reports() {
  const [d, setD] = useState<any>();
  const [e, setE] = useState('');
  const [action, setAction] = useState<{ id: string; action: 'dismiss' | 'hide' | 'delete' }>();
  const load = () =>
    void api<any>('/admin/reports?page=1')
      .then(setD)
      .catch((x) => setE(errorMessage(x)));
  useEffect(load, []);
  if (e) return <ErrorBox message={e} />;
  if (!d) return <Loading />;
  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-red-600">MODERATION</p>
        <h1 className="text-3xl font-bold">Content reports</h1>
        <p className="mt-1 text-slate-500">Review open community reports.</p>
      </div>
      {d.items?.length ? (
        <div className="space-y-3">
          {d.items.map((r: any) => (
            <div key={r._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex justify-between">
                <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                  {r.contentType}
                </span>
                <span className="text-xs text-slate-400">
                  {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ''}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-700">{r.reason}</p>
              <p className="mt-1 text-xs text-slate-500">
                Reported by {r.reporterId?.name || r.reporterId?.email || 'traveler'}
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => setAction({ id: r._id, action: 'dismiss' })}
                  className="rounded-lg border px-3 py-2 text-xs font-semibold"
                >
                  Dismiss
                </button>
                <button
                  onClick={() => setAction({ id: r._id, action: 'hide' })}
                  className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800"
                >
                  Hide
                </button>
                <button
                  onClick={() => setAction({ id: r._id, action: 'delete' })}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState text="No open reports." />
      )}
      <ConfirmDialog
        open={!!action}
        title={`${action?.action} reported content?`}
        message="This will resolve the report and cannot be undone."
        onCancel={() => setAction(undefined)}
        onConfirm={async () => {
          if (action) {
            try {
              await api(`/reports/${action.id}/resolve`, {
                method: 'POST',
                body: JSON.stringify({ action: action.action }),
              });
              load();
            } catch (x) {
              setE(errorMessage(x));
            }
          }
          setAction(undefined);
        }}
      />
    </section>
  );
}
