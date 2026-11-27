'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, errorMessage } from '@/lib/api';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';

type RefundInfo = {
  status?: string;
  amount?: number;
  currency?: string;
  reason?: string;
  policy?: string | Record<string, unknown> | null;
  createdAt?: string;
};

function RefundContent() {
  const { id } = useParams<{ id: string }>();
  const [refund, setRefund] = useState<RefundInfo | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<RefundInfo & { refund?: RefundInfo }>(`/refunds/${id}`)
      .then((r) => setRefund(r.refund ?? r))
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Loading text="Loading refund..." />;
  if (!refund) return <ErrorBox message={error || 'Refund not found.'} />;

  return (
    <div className="mx-auto max-w-lg animate-fade-in">
      <h1 className="mb-6 text-2xl font-bold tracking-tight text-slate-900">Refund Status</h1>
      <div className="flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <span className="text-sm text-slate-500">Status</span>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold capitalize text-blue-700">
            {refund.status}
          </span>
        </div>
        {refund.amount != null && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Refund amount</span>
            <span className="font-semibold text-slate-900">{refund.amount} {String(refund.currency || '').toUpperCase()}</span>
          </div>
        )}
        {refund.reason && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Reason</span>
            <span className="text-slate-800">{refund.reason}</span>
          </div>
        )}
        {refund.policy && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Policy applied</span>
            <span className="text-slate-800">{typeof refund.policy === 'string' ? refund.policy : JSON.stringify(refund.policy)}</span>
          </div>
        )}
        {refund.createdAt && (
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Requested</span>
            <span className="text-slate-700">{new Date(refund.createdAt).toLocaleString()}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RefundPage() {
  return (
    <ProtectedRoute>
      <RefundContent />
    </ProtectedRoute>
  );
}
