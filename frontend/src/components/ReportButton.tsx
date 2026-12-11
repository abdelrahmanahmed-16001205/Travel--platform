'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorMessage, loginRedirectUrl } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ErrorBox from './ErrorBox';
import SuccessBox from './SuccessBox';
type Props = { contentType: 'post' | 'comment' | 'review' | 'itinerary'; contentId: string };
export default function ReportButton({ contentType, contentId }: Props) {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason.trim()) return setError('Please enter a reason.');
    setBusy(true);
    setError('');
    try {
      await api('/reports', { method: 'POST', body: JSON.stringify({ contentType, contentId, reason }) });
      setOk('Report submitted. Thank you.');
      setOpen(false);
      setReason('');
    } catch (e) {
      setError(errorMessage(e).includes('already') ? 'You have already reported this item.' : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!user) {
            router.push(loginRedirectUrl());
            return;
          }
          setOpen(true);
        }}
        className="text-sm font-medium text-slate-500 hover:text-red-600"
      >
        Report
      </button>
      {ok && <SuccessBox message={ok} />}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">Report content</h2>
            <p className="mt-1 text-sm text-slate-500">Tell our moderation team what is wrong.</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={4}
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-blue-600"
              placeholder="Reason"
            />
            <ErrorBox message={error} />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl border px-4 py-2 text-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit()}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'Sending...' : 'Submit report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
