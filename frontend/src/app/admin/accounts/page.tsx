'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  ACCOUNT_STATUS_OPTIONS,
  ROLE_OPTIONS,
  accountStatusLabel,
  adminCard,
  adminHint,
  adminInput,
  adminLabel,
  adminPanel,
  adminPrimaryButton,
  adminSecondaryButton,
  adminSelect,
  adminSmallButton,
  adminSmallDangerButton,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  displayPerson,
  formatDate,
  initials,
  roleLabel,
  roleTone,
  statusTone,
  type AdminAccount,
  type Paged,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
import Badge from '@/components/admin/Badge';
import Pagination from '@/components/admin/Pagination';
import ResetPasswordDialog, {
  type ResetPasswordTarget,
} from '@/components/admin/ResetPasswordDialog';

type Filters = { search: string; role: string; status: string };

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  action: () => Promise<void>;
};

const EMPTY_FILTERS: Filters = { search: '', role: '', status: '' };
const EMPTY_PAGE: Paged<AdminAccount> = { items: [], page: 1, pageSize: 10, total: 0 };

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const currentUserId = user?._id ?? user?.id ?? '';

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminAccount>>(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [resetTarget, setResetTarget] = useState<ResetPasswordTarget | null>(null);

  const load = useCallback(async (targetPage: number, nextFilters: Filters) => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ page: String(Math.max(1, targetPage)) });
      const search = nextFilters.search.trim();
      if (search) query.set('search', search);
      if (nextFilters.role) query.set('role', nextFilters.role);
      if (nextFilters.status) query.set('status', nextFilters.status);
      const result = await api<Paged<AdminAccount>>(`/admin/accounts?${query.toString()}`);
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

  const updateFilter = (key: keyof Filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const applyFilters = (event: React.FormEvent) => {
    event.preventDefault();
    setSuccess('');
    void load(1, filters);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSuccess('');
    void load(1, EMPTY_FILTERS);
  };

  const changePage = (nextPage: number) => {
    setSuccess('');
    void load(nextPage, filters);
  };

  const askStatusChange = (account: AdminAccount) => {
    const suspending = account.status === 'active';
    setConfirm({
      title: `${suspending ? 'Suspend' : 'Reactivate'} ${account.name}?`,
      message: suspending
        ? 'The account will be blocked from signing in until an administrator reactivates it.'
        : 'The account will be restored and allowed to sign in again.',
      confirmLabel: suspending ? 'Suspend account' : 'Reactivate account',
      tone: suspending ? 'danger' : 'primary',
      action: async () => {
        await api(`/admin/accounts/${account._id}/${suspending ? 'suspend' : 'reactivate'}`, {
          method: 'PATCH',
        });
        setSuccess(`${account.name} was ${suspending ? 'suspended' : 'reactivated'}.`);
        const targetPage = data.items.length === 1 && page > 1 ? page - 1 : page;
        await load(targetPage, filters);
      },
    });
  };

  const runConfirmedAction = async () => {
    if (!confirm || confirmBusy) return;
    setConfirmBusy(true);
    setError('');
    setSuccess('');
    try {
      await confirm.action();
    } catch (err: unknown) {
      setError(errorMessage(err));
    } finally {
      setConfirmBusy(false);
      setConfirm(null);
    }
  };

  const visibleAccounts = data.items;

  return (
    <div className="space-y-6">
      <ErrorBox message={error} />
      <SuccessBox message={success} />

      <form onSubmit={applyFilters} className={adminCard}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Find an account</h2>
            <p className="mt-1 text-sm text-slate-500">
              Search by name or email, then narrow by role and status.
            </p>
          </div>
          {loading && visibleAccounts.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Refreshing…</span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1.5">
            <span className={adminLabel}>Search</span>
            <input
              value={filters.search}
              onChange={(event) => updateFilter('search', event.target.value)}
              placeholder="Name or email"
              className={adminInput}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={adminLabel}>Role</span>
            <select
              value={filters.role}
              onChange={(event) => updateFilter('role', event.target.value)}
              className={adminSelect}
            >
              <option value="">All roles</option>
              {ROLE_OPTIONS.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={adminLabel}>Status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
              className={adminSelect}
            >
              <option value="">All statuses</option>
              {ACCOUNT_STATUS_OPTIONS.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={loading} className={adminPrimaryButton}>
              Apply filters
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
            <h2 className="text-lg font-semibold text-slate-900">Accounts</h2>
            <p className={adminHint}>
              {data.total.toLocaleString('en')} account{data.total === 1 ? '' : 's'} match the
              current filters
            </p>
          </div>
          {loading && visibleAccounts.length > 0 && (
            <span className="text-xs font-medium text-slate-400">Updating list…</span>
          )}
        </div>

        {loading && visibleAccounts.length === 0 ? (
          <Loading text="Loading accounts..." />
        ) : visibleAccounts.length === 0 ? (
          <div className="p-5">
            <EmptyState text="No accounts match these filters." />
          </div>
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
              <table className="w-full min-w-[900px] border-collapse">
                <thead className="bg-slate-50">
                  <tr>
                    <th className={adminTableHead}>Account</th>
                    <th className={adminTableHead}>Role</th>
                    <th className={adminTableHead}>Status</th>
                    <th className={adminTableHead}>Joined</th>
                    <th className={`${adminTableHead} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAccounts.map((account) => {
                    const person = displayPerson(account);
                    const isSelf = currentUserId === account._id;
                    const canReset = account.role !== 'admin';
                    return (
                      <tr key={account._id} className={adminTableRow}>
                        <td className={adminTableCell}>
                          <div className="flex items-center gap-3">
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                              {initials(account.name || account.email)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {person.name}
                                {isSelf && (
                                  <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-xs text-slate-500">{account.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className={adminTableCell}>
                          <Badge tone={roleTone(account.role)}>{roleLabel(account.role)}</Badge>
                        </td>
                        <td className={adminTableCell}>
                          <Badge tone={statusTone(account.status)}>
                            {accountStatusLabel(account.status)}
                          </Badge>
                        </td>
                        <td className={adminTableCell}>
                          <span className="text-slate-600">{formatDate(account.createdAt)}</span>
                        </td>
                        <td className={`${adminTableCell} text-right`}>
                          <div className="flex flex-wrap justify-end gap-2">
                            {canReset && (
                              <button
                                type="button"
                                onClick={() =>
                                  setResetTarget({
                                    _id: account._id,
                                    name: account.name,
                                    email: account.email,
                                  })
                                }
                                className={adminSmallButton}
                              >
                                Reset password
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => askStatusChange(account)}
                              disabled={isSelf}
                              title={
                                isSelf ? 'You cannot change the status of your own account.' : undefined
                              }
                              className={
                                account.status === 'active'
                                  ? adminSmallDangerButton
                                  : adminSmallButton
                              }
                            >
                              {account.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                          </div>
                        </td>
                      </tr>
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

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        busy={confirmBusy}
        confirmLabel={confirm?.confirmLabel}
        tone={confirm?.tone}
        onCancel={() => {
          if (!confirmBusy) setConfirm(null);
        }}
        onConfirm={() => void runConfirmedAction()}
      />

      <ResetPasswordDialog
        open={!!resetTarget}
        account={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(message) => setSuccess(message)}
      />
    </div>
  );
}
