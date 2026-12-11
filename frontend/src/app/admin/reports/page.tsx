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
  const [page, setPage] = useState(1);
  const [e, setE] = useState('');
  const [msg, setMsg] = useState('');
  const [directType, setDirectType] = useState<'post' | 'comment' | 'review' | 'itinerary'>('post');
  const [directId, setDirectId] = useState('');
  const [directAction, setDirectAction] = useState<'hide' | 'delete' | null>(null);
  const [action, setAction] = useState<{ id: string; action: 'dismiss' | 'hide' | 'delete' }>();
  const load = (targetPage = page) =>
    void api<any>(`/admin/reports?page=${targetPage}`)
      .then(setD)
      .catch((x) => setE(errorMessage(x)));
  useEffect(() => {
    load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  if (e) return <ErrorBox message={e} />;
  if (!d) return <Loading />;
  return (
    <section className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-red-600">MODERATION</p>
        <h1 className="text-3xl font-bold">Content reports</h1>
        <p className="mt-1 text-slate-500">Review open community reports.</p>
      </div>
      {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{msg}</p>}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Direct content moderation</h2>
        <p className="mt-1 text-xs text-slate-500">
          Hide or delete any post, comment, review or itinerary directly (even before it is reported). You can also use Admin Hide/Delete buttons directly on posts, reviews and itineraries.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={directType}
            onChange={(ev) => setDirectType(ev.target.value as 'post' | 'comment' | 'review' | 'itinerary')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="post">Post</option>
            <option value="comment">Comment</option>
            <option value="review">Review</option>
            <option value="itinerary">Itinerary</option>
          </select>
          <input
            value={directId}
            onChange={(ev) => setDirectId(ev.target.value)}
            placeholder="Content ID (Mongo ObjectId)"
            className="min-w-64 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={!directId.trim()}
            onClick={() => setDirectAction('hide')}
            className="rounded-xl bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-800 disabled:opacity-40"
          >
            Hide directly
          </button>
          <button
            type="button"
            disabled={!directId.trim()}
            onClick={() => setDirectAction('delete')}
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
          >
            Delete directly
          </button>
        </div>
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
      <ConfirmDialog
        open={!!directAction}
        title={`${directAction ?? 'moderate'} this ${directType}?`}
        message="This moderation action will be written to the audit log."
        onCancel={() => setDirectAction(null)}
        onConfirm={async () => {
          if (directAction && directId.trim()) {
            try {
              setE('');
              await api(`/admin/content/${directType}/${directId.trim()}`, {
                method: 'PATCH',
                body: JSON.stringify({ action: directAction, confirm: true }),
              });
              setMsg(`${directType} ${directAction === 'hide' ? 'hidden' : 'deleted'}.`);
              setDirectId('');
            } catch (x) {
              setE(errorMessage(x));
            }
          }
          setDirectAction(null);
        }}
      />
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
