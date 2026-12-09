'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import {
  AUDIT_ACTIONS,
  actionTone,
  adminCard,
  adminHint,
  adminInput,
  adminLabel,
  adminPanel,
  adminPrimaryButton,
  adminSecondaryButton,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  displayPerson,
  formatDateTime,
  titleCase,
  type AuditLog,
  type Paged,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import EmptyState from '@/components/EmptyState';
import Badge from '@/components/admin/Badge';
import Pagination from '@/components/admin/Pagination';

type Filters = { action: string };

const EMPTY_FILTERS: Filters = { action: '' };
const EMPTY_PAGE: Paged<AuditLog> = { items: [], page: 1, pageSize: 10, total: 0 };

export default function AdminAuditLogsPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AuditLog>>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async (targetPage: number, nextFilters: Filters) => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({
        page: String(Math.max(1, targetPage)),
        limit: '10',
      });
      const action = nextFilters.action.trim();
      if (action) query.set('action', action);
      const result = await api<Paged<AuditLog>>(`/admin/audit-logs?${query.toString()}`);
      setData(result);
      setPage(result.page);
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(1, EMPTY_FILTERS));
  }, [load]);

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setExpandedId(null);
    void load(1, filters);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setExpandedId(null);
    void load(1, EMPTY_FILTERS);
  };

  const changePage = (nextPage: number) => {
    setExpandedId(null);
    void load(nextPage, filters);
  };

  return (
    <div className="space-y-6">
      <ErrorBox message={error} />

      <form onSubmit={applyFilters} className={adminCard}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Filter audit logs</h2>
            <p className="mt-1 text-sm text-slate-500">
              Every sensitive admin action is recorded. Choose a known action or type your own.
            </p>
          </div>
          {loading && data.items.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Refreshing…</span>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className={adminLabel}>Action</span>
            <input
              list="admin-audit-actions"
              value={filters.action}
              onChange={(event) =>
                setFilters((current) => ({ ...current, action: event.target.value }))
              }
              placeholder="All actions"
              className={adminInput}
            />
            <datalist id="admin-audit-actions">
              {AUDIT_ACTIONS.map((action) => (
                <option key={action} value={action} />
              ))}
            </datalist>
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={loading} className={adminPrimaryButton}>
              Apply filter
            </button>
            <button
              type="button"
              onClick={resetFilters}
              disabled={loading}
              className={adminSecondaryButton}
            >
              Reset
            </button>
          </div>
        </div>
      </form>

      <section className={adminPanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Audit trail</h2>
            <p className={adminHint}>
              {data.total.toLocaleString('en')} entr{data.total === 1 ? 'y' : 'ies'} match the
              current filter
            </p>
          </div>
          {loading && data.items.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Updating list…</span>
          )}
        </div>

        {loading && data.items.length === 0 ? (
          <Loading text="Loading audit logs..." />
        ) : data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState text="No audit log entries match this filter." />
          </div>
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
              <table className="w-full min-w-[980px] border-collapse">
                <thead className="bg-slate-50">
                  <tr>
                    <th className={adminTableHead}>When</th>
                    <th className={adminTableHead}>Admin</th>
                    <th className={adminTableHead}>Action</th>
                    <th className={adminTableHead}>Entity</th>
                    <th className={adminTableHead}>Entity ID</th>
                    <th className={`${adminTableHead} text-right`}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((log) => {
                    const admin = displayPerson(log.adminId);
                    const hasDetails =
                      !!log.details && Object.keys(log.details).length > 0;
                    const expanded = expandedId === log._id;
                    return (
                      <FragmentRow
                        key={log._id}
                        log={log}
                        adminName={admin.name}
                        adminEmail={admin.email}
                        hasDetails={hasDetails}
                        expanded={expanded}
                        onToggle={() => setExpandedId(expanded ? null : log._id)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={data.pageSize || 10}
              total={data.total}
              onPageChange={changePage}
              disabled={loading}
            />
          </>
        )}
      </section>
    </div>
  );
}

function FragmentRow({
  log,
  adminName,
  adminEmail,
  hasDetails,
  expanded,
  onToggle,
}: {
  log: AuditLog;
  adminName: string;
  adminEmail: string;
  hasDetails: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className={adminTableRow}>
        <td className={adminTableCell}>
          <span className="whitespace-nowrap text-slate-700">{formatDateTime(log.createdAt)}</span>
        </td>
        <td className={adminTableCell}>
          <p className="font-medium text-slate-900">{adminName}</p>
          {adminEmail && <p className="text-xs text-slate-500">{adminEmail}</p>}
        </td>
        <td className={adminTableCell}>
          <Badge tone={actionTone(log.action)}>{titleCase(log.action)}</Badge>
        </td>
        <td className={adminTableCell}>
          <Badge tone="neutral">{titleCase(log.entityType)}</Badge>
        </td>
        <td className={adminTableCell}>
          <span
            className="block max-w-[180px] truncate font-mono text-xs text-slate-500"
            title={log.entityId}
          >
            {log.entityId || '—'}
          </span>
        </td>
        <td className={`${adminTableCell} text-right`}>
          {hasDetails ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={expanded}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {expanded ? 'Hide details' : 'View details'}
            </button>
          ) : (
            <span className="text-xs text-slate-400">No details</span>
          )}
        </td>
      </tr>
      {expanded && hasDetails && (
        <tr>
          <td colSpan={6} className="bg-slate-50 px-4 pb-4">
            <pre className="animate-fade-in max-h-72 overflow-auto rounded-xl bg-slate-900 p-4 text-xs leading-5 text-slate-100">
              {JSON.stringify(log.details, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  );
}
