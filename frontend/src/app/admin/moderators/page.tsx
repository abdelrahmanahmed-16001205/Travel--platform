'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { cityName } from '@/lib/itinerary';
import {
  TEMPORARY_PASSWORD_PATTERN,
  accountStatusLabel,
  adminCard,
  adminHint,
  adminInput,
  adminLabel,
  adminPanel,
  adminPrimaryButton,
  adminSelect,
  adminSmallButton,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  displayPerson,
  formatDate,
  isMongoId,
  roleLabel,
  roleTone,
  statusTone,
  type AdminAccount,
  type Paged,
  type ProviderOption,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import FormField from '@/components/FormField';
import Badge from '@/components/admin/Badge';
import ResetPasswordDialog, {
  type ResetPasswordTarget,
} from '@/components/admin/ResetPasswordDialog';

type ModeratorRole = 'airline_moderator' | 'hotel_moderator';

type ModeratorForm = {
  name: string;
  email: string;
  role: ModeratorRole;
  providerId: string;
  temporaryPassword: string;
};

const EMPTY_FORM: ModeratorForm = {
  name: '',
  email: '',
  role: 'hotel_moderator',
  providerId: '',
  temporaryPassword: '',
};

type CreatedModerator = { id?: string; name: string; email: string; role: string };

export default function AdminModeratorsPage() {
  const [form, setForm] = useState<ModeratorForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreatedModerator | null>(null);

  const [hotels, setHotels] = useState<ProviderOption[]>([]);
  const [hotelsLoading, setHotelsLoading] = useState(false);
  const [hotelsError, setHotelsError] = useState('');

  const [moderators, setModerators] = useState<AdminAccount[]>([]);
  const [moderatorsLoading, setModeratorsLoading] = useState(true);
  const [moderatorsError, setModeratorsError] = useState('');
  const [resetTarget, setResetTarget] = useState<ResetPasswordTarget | null>(null);

  const refreshHotels = useCallback(async () => {
    setHotelsLoading(true);
    setHotelsError('');
    try {
      const result = await api<{ items: ProviderOption[] }>('/hotels/search?limit=100');
      setHotels(result.items ?? []);
    } catch (err: unknown) {
      setHotelsError(errorMessage(err));
    } finally {
      setHotelsLoading(false);
    }
  }, []);

  const refreshModerators = useCallback(async () => {
    setModeratorsLoading(true);
    setModeratorsError('');
    try {
      const [airlineModerators, hotelModerators] = await Promise.all([
        api<Paged<AdminAccount>>('/admin/accounts?role=airline_moderator&page=1'),
        api<Paged<AdminAccount>>('/admin/accounts?role=hotel_moderator&page=1'),
      ]);
      setModerators(
        [...airlineModerators.items, ...hotelModerators.items].sort((first, second) =>
          (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
        ),
      );
    } catch (err: unknown) {
      setModeratorsError(errorMessage(err));
    } finally {
      setModeratorsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshHotels);
  }, [refreshHotels]);

  useEffect(() => {
    void Promise.resolve().then(refreshModerators);
  }, [refreshModerators]);

  const updateForm = <Key extends keyof ModeratorForm>(key: Key, value: ModeratorForm[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const changeRole = (role: ModeratorRole) => {
    setForm((current) => ({ ...current, role, providerId: '' }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    setSuccess('');
    setCreated(null);

    const name = form.name.trim();
    const email = form.email.trim();
    const providerId = form.providerId.trim();
    const temporaryPassword = form.temporaryPassword.trim();

    if (!name) {
      setFormError('Enter the moderator’s full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (!isMongoId(providerId)) {
      setFormError('Enter a valid 24-character provider ID.');
      return;
    }
    if (!TEMPORARY_PASSWORD_PATTERN.test(temporaryPassword)) {
      setFormError('The temporary password needs at least 8 characters, one letter and one number.');
      return;
    }

    const selectedHotel = hotels.find((hotel) => hotel._id === providerId);
    if (form.role === 'hotel_moderator' && selectedHotel?.moderatorId) {
      setFormError('That hotel already has a moderator assigned. Choose another hotel.');
      return;
    }

    setBusy(true);
    try {
      const result = await api<CreatedModerator>('/admin/accounts/moderators', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          role: form.role,
          providerId,
          temporaryPassword,
        }),
      });
      setCreated(result);
      setSuccess(
        `Moderator account created for ${result.name} (${result.email}). Share the temporary password securely; they must change it at first login.`,
      );
      setForm(EMPTY_FORM);
      await Promise.all([refreshModerators(), refreshHotels()]);
    } catch (err: unknown) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const selectedHotel = hotels.find((hotel) => hotel._id === form.providerId.trim());

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form onSubmit={submit} className={adminCard}>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Create a moderator account</h2>
            <p className="mt-1 text-sm text-slate-500">
              Each airline or hotel can have one moderator. The moderator signs in with the
              temporary password and must replace it immediately.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <ErrorBox message={formError} />
            <SuccessBox message={success} />

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={adminLabel}>Full name</span>
                <input
                  value={form.name}
                  onChange={(event) => updateForm('name', event.target.value)}
                  placeholder="Daniel Rivera"
                  className={adminInput}
                  required
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={adminLabel}>Email address</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => updateForm('email', event.target.value)}
                  placeholder="daniel.rivera@example.com"
                  className={adminInput}
                  required
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className={adminLabel}>Moderator role</span>
              <select
                value={form.role}
                onChange={(event) => changeRole(event.target.value as ModeratorRole)}
                className={adminSelect}
              >
                <option value="hotel_moderator">Hotel moderator</option>
                <option value="airline_moderator">Airline moderator</option>
              </select>
            </label>

            {form.role === 'hotel_moderator' && (
              <label className="flex flex-col gap-1.5">
                <span className={adminLabel}>Hotel provider</span>
                <select
                  value={hotels.some((hotel) => hotel._id === form.providerId) ? form.providerId : ''}
                  onChange={(event) => updateForm('providerId', event.target.value)}
                  className={adminSelect}
                  disabled={hotelsLoading}
                >
                  <option value="">Select a hotel</option>
                  {hotels.map((hotel) => (
                    <option key={hotel._id} value={hotel._id} disabled={!!hotel.moderatorId}>
                      {hotel.name ?? hotel._id}
                      {hotel.city ? ` · ${cityName(hotel.city)}` : ''}
                      {hotel.moderatorId ? ' (already assigned)' : ''}
                    </option>
                  ))}
                </select>
                <span className={adminHint}>
                  {hotelsLoading
                    ? 'Loading hotels…'
                    : selectedHotel?.moderatorId
                      ? 'This hotel already has a moderator. Pick another hotel or enter a different provider ID.'
                      : 'A provider can only have one moderator. You can also enter the provider ID below.'}
                </span>
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className={adminLabel}>
                {form.role === 'airline_moderator' ? 'Airline provider ID' : 'Provider ID'}
              </span>
              <input
                value={form.providerId}
                onChange={(event) => updateForm('providerId', event.target.value)}
                placeholder="24-character MongoDB provider ID"
                className={`${adminInput} font-mono`}
                required
              />
              <span className={adminHint}>
                {form.role === 'airline_moderator'
                  ? 'Enter the airline provider ID directly. The API validates that the airline exists.'
                  : 'Use this when the hotel is not listed, for example if it is already deactivated.'}
              </span>
            </label>

            {hotelsError && form.role === 'hotel_moderator' && (
              <ErrorBox message={`${hotelsError} You can still enter the provider ID manually.`} />
            )}

            <FormField
              label="Temporary password"
              type="password"
              value={form.temporaryPassword}
              onChange={(event) => updateForm('temporaryPassword', event.target.value)}
              hint="At least 8 characters, with one letter and one number."
              autoComplete="new-password"
              required
            />

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy} className={adminPrimaryButton}>
                {busy ? 'Creating account…' : 'Create moderator'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setFormError('');
                  setSuccess('');
                  setCreated(null);
                }}
                className="text-sm font-medium text-slate-500 transition hover:text-slate-800 disabled:opacity-50"
              >
                Clear form
              </button>
            </div>
          </div>
        </form>

        <aside className="space-y-4">
          <section className={adminCard}>
            <h2 className="text-base font-semibold text-slate-900">Before you create</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li className="flex gap-2">
                <span className="text-blue-600">•</span>
                A provider can only have one moderator at a time.
              </li>
              <li className="flex gap-2">
                <span className="text-blue-600">•</span>
                Temporary passwords need 8+ characters, one letter and one number.
              </li>
              <li className="flex gap-2">
                <span className="text-blue-600">•</span>
                The moderator is marked to change the password at first login.
              </li>
              <li className="flex gap-2">
                <span className="text-blue-600">•</span>
                Airlines must be assigned by provider ID because the API does not expose an airline
                list.
              </li>
            </ul>
          </section>

          {created && (
            <section className={`${adminCard} animate-fade-in`}>
              <h2 className="text-base font-semibold text-slate-900">Account created</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Name</dt>
                  <dd className="font-medium text-slate-900">{created.name}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="break-all text-right font-medium text-slate-900">
                    {created.email}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Role</dt>
                  <dd>
                    <Badge tone={roleTone(created.role)}>{roleLabel(created.role)}</Badge>
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </aside>
      </div>

      <section className={adminPanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Existing moderators</h2>
            <p className={adminHint}>
              The 10 most recent moderators for each provider type. Use Accounts for a full search.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshModerators()}
            disabled={moderatorsLoading}
            className={adminSmallButton}
          >
            Refresh
          </button>
        </div>

        <div className="px-4 pt-4">
          <ErrorBox message={moderatorsError} />
        </div>

        {moderatorsLoading ? (
          <Loading text="Loading moderators..." />
        ) : moderators.length === 0 ? (
          <div className="p-5">
            <EmptyState text="No moderator accounts exist yet." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead className="bg-slate-50">
                <tr>
                  <th className={adminTableHead}>Moderator</th>
                  <th className={adminTableHead}>Role</th>
                  <th className={adminTableHead}>Status</th>
                  <th className={adminTableHead}>Created</th>
                  <th className={`${adminTableHead} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {moderators.map((moderator) => {
                  const person = displayPerson(moderator);
                  return (
                    <tr key={moderator._id} className={adminTableRow}>
                      <td className={adminTableCell}>
                        <p className="font-semibold text-slate-900">{person.name}</p>
                        <p className="text-xs text-slate-500">{moderator.email}</p>
                      </td>
                      <td className={adminTableCell}>
                        <Badge tone={roleTone(moderator.role)}>{roleLabel(moderator.role)}</Badge>
                      </td>
                      <td className={adminTableCell}>
                        <Badge tone={statusTone(moderator.status)}>
                          {accountStatusLabel(moderator.status)}
                        </Badge>
                      </td>
                      <td className={adminTableCell}>{formatDate(moderator.createdAt)}</td>
                      <td className={`${adminTableCell} text-right`}>
                        <button
                          type="button"
                          onClick={() =>
                            setResetTarget({
                              _id: moderator._id,
                              name: moderator.name,
                              email: moderator.email,
                            })
                          }
                          className={adminSmallButton}
                        >
                          Reset password
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ResetPasswordDialog
        open={!!resetTarget}
        account={resetTarget}
        onClose={() => setResetTarget(null)}
        onSuccess={(message) => setSuccess(message)}
      />
    </div>
  );
}
