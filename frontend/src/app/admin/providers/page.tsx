'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { cityName, countryName } from '@/lib/itinerary';
import {
  adminCard,
  adminDangerOutlineButton,
  adminHint,
  adminInput,
  adminLabel,
  adminPanel,
  adminPrimaryButton,
  adminSmallButton,
  adminSmallDangerButton,
  adminTableCell,
  adminTableHead,
  adminTableRow,
  isMongoId,
  type AirlineOption,
  type ProviderOption,
} from '@/lib/admin';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
import Badge from '@/components/admin/Badge';

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  action: () => Promise<void>;
};

export default function AdminProvidersPage() {
  const [hotels, setHotels] = useState<ProviderOption[]>([]);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [hotelsError, setHotelsError] = useState('');
  const [hotelSearch, setHotelSearch] = useState('');
  const [hotelId, setHotelId] = useState('');

  const [airlineId, setAirlineId] = useState('');
  const [airline, setAirline] = useState<AirlineOption | null>(null);
  const [airlineError, setAirlineError] = useState('');
  const [airlineLookupLoading, setAirlineLookupLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadHotels = useCallback(async () => {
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

  const lookupAirline = useCallback(async (id: string) => {
    const trimmed = id.trim();
    if (!isMongoId(trimmed)) {
      setAirline(null);
      setAirlineError('Enter a valid 24-character airline provider ID.');
      return null;
    }
    setAirlineLookupLoading(true);
    setAirlineError('');
    try {
      const result = await api<AirlineOption | null>(`/airlines/${trimmed}`);
      setAirline(result);
      if (!result) {
        setAirlineError('No airline was found with this ID. You can still try an action by ID.');
      }
      return result;
    } catch (err: unknown) {
      setAirline(null);
      setAirlineError(errorMessage(err));
      return null;
    } finally {
      setAirlineLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadHotels);
  }, [loadHotels]);

  const askProviderAction = (
    type: 'airline' | 'hotel',
    id: string,
    name: string,
    activate: boolean,
  ) => {
    const trimmed = id.trim();
    if (!isMongoId(trimmed)) {
      setError(
        `Enter a valid 24-character ${type === 'airline' ? 'airline' : 'hotel'} provider ID.`,
      );
      return;
    }
    setError('');
    setSuccess('');
    setConfirm({
      title: `${activate ? 'Reactivate' : 'Deactivate'} ${name}?`,
      message: activate
        ? `${name} will become available to customers and its moderator again. This is recorded in the audit log.`
        : `${name} will be hidden from customers and its moderator will be notified. This is recorded in the audit log.`,
      confirmLabel: activate ? 'Reactivate provider' : 'Deactivate provider',
      tone: activate ? 'primary' : 'danger',
      action: async () => {
        await api(
          `/admin/providers/${type === 'airline' ? 'airlines' : 'hotels'}/${trimmed}/${
            activate ? 'reactivate' : 'deactivate'
          }`,
          { method: 'PATCH' },
        );
        setSuccess(`${name} was ${activate ? 'reactivated' : 'deactivated'}.`);
        if (type === 'hotel') {
          await loadHotels();
        } else {
          await lookupAirline(trimmed);
        }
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

  const query = hotelSearch.trim().toLowerCase();
  const filteredHotels = query
    ? hotels.filter((hotel) =>
        `${hotel.name ?? ''} ${hotel.city ?? ''} ${hotel.country ?? ''} ${hotel._id}`
          .toLowerCase()
          .includes(query),
      )
    : hotels;

  return (
    <div className="space-y-6">
      <ErrorBox message={error} />
      <SuccessBox message={success} />

      <section className={adminPanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Hotel providers</h2>
            <p className={adminHint}>
              Up to 100 active hotels are listed. Use the provider ID form for inactive hotels.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadHotels()}
            disabled={hotelsLoading}
            className={adminSmallButton}
          >
            Refresh
          </button>
        </div>

        <div className="border-b border-slate-100 px-4 py-3">
          <label className="flex max-w-md flex-col gap-1.5">
            <span className={adminLabel}>Filter the loaded hotels</span>
            <input
              value={hotelSearch}
              onChange={(event) => setHotelSearch(event.target.value)}
              placeholder="Hotel name, city or provider ID"
              className={adminInput}
            />
          </label>
        </div>

        <div className="px-4 pt-4">
          <ErrorBox message={hotelsError} />
        </div>

        {hotelsLoading ? (
          <Loading text="Loading hotels..." />
        ) : filteredHotels.length === 0 ? (
          <div className="p-5">
            <EmptyState
              text={
                hotels.length === 0
                  ? 'No active hotels were returned. Use the provider ID form below.'
                  : 'No loaded hotels match this filter.'
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead className="bg-slate-50">
                <tr>
                  <th className={adminTableHead}>Hotel</th>
                  <th className={adminTableHead}>Location</th>
                  <th className={adminTableHead}>Status</th>
                  <th className={adminTableHead}>Moderator</th>
                  <th className={`${adminTableHead} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredHotels.map((hotel) => (
                  <tr key={hotel._id} className={adminTableRow}>
                    <td className={adminTableCell}>
                      <p className="font-semibold text-slate-900">
                        {hotel.name || 'Unnamed hotel'}
                      </p>
                      <p className="font-mono text-xs text-slate-400">{hotel._id}</p>
                    </td>
                    <td className={adminTableCell}>
                      {[cityName(hotel.city ?? ''), countryName(hotel.country ?? '')]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </td>
                    <td className={adminTableCell}>
                      <Badge tone={hotel.active === false ? 'error' : 'success'}>
                        {hotel.active === false ? 'Deactivated' : 'Active'}
                      </Badge>
                    </td>
                    <td className={adminTableCell}>
                      {hotel.moderatorId ? (
                        <span className="font-mono text-xs text-slate-500">{hotel.moderatorId}</span>
                      ) : (
                        <span className="text-xs text-slate-400">Not assigned</span>
                      )}
                    </td>
                    <td className={`${adminTableCell} text-right`}>
                      <button
                        type="button"
                        onClick={() =>
                          askProviderAction('hotel', hotel._id, hotel.name || 'this hotel', false)
                        }
                        className={adminSmallDangerButton}
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={adminCard}>
          <h2 className="text-lg font-semibold text-slate-900">Manage a hotel by ID</h2>
          <p className="mt-1 text-sm text-slate-500">
            Use this for hotels that are not in the active list, including already deactivated
            providers.
          </p>
          <div className="mt-4 space-y-3">
            <label className="flex flex-col gap-1.5">
              <span className={adminLabel}>Hotel provider ID</span>
              <input
                value={hotelId}
                onChange={(event) => setHotelId(event.target.value)}
                placeholder="24-character MongoDB provider ID"
                className={`${adminInput} font-mono`}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  askProviderAction('hotel', hotelId, 'this hotel', false)
                }
                disabled={confirmBusy}
                className={adminDangerOutlineButton}
              >
                Deactivate by ID
              </button>
              <button
                type="button"
                onClick={() =>
                  askProviderAction('hotel', hotelId, 'this hotel', true)
                }
                disabled={confirmBusy}
                className={adminPrimaryButton}
              >
                Reactivate by ID
              </button>
            </div>
          </div>
        </section>

        <section className={adminCard}>
          <h2 className="text-lg font-semibold text-slate-900">Airline providers</h2>
          <p className="mt-1 text-sm text-slate-500">
            Look up an airline by provider ID, then deactivate or reactivate it. Actions also work
            when the lookup fails.
          </p>

          <div className="mt-4 space-y-3">
            <label className="flex flex-col gap-1.5">
              <span className={adminLabel}>Airline provider ID</span>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={airlineId}
                  onChange={(event) => setAirlineId(event.target.value)}
                  placeholder="24-character MongoDB provider ID"
                  className={`${adminInput} font-mono`}
                />
                <button
                  type="button"
                  onClick={() => void lookupAirline(airlineId)}
                  disabled={airlineLookupLoading}
                  className={adminSmallButton}
                >
                  {airlineLookupLoading ? 'Looking up…' : 'Look up'}
                </button>
              </div>
            </label>

            <ErrorBox message={airlineError} />

            {airline && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {airline.name || 'Unnamed airline'}
                    </p>
                    <p className="font-mono text-xs text-slate-500">{airline._id}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {airline.code && <Badge tone="info">{airline.code}</Badge>}
                    <Badge tone={airline.active === false ? 'error' : 'success'}>
                      {airline.active === false ? 'Deactivated' : 'Active'}
                    </Badge>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  askProviderAction(
                    'airline',
                    airlineId,
                    airline?.name || 'this airline',
                    false,
                  )
                }
                disabled={confirmBusy}
                className={adminDangerOutlineButton}
              >
                Deactivate airline
              </button>
              <button
                type="button"
                onClick={() =>
                  askProviderAction(
                    'airline',
                    airlineId,
                    airline?.name || 'this airline',
                    true,
                  )
                }
                disabled={confirmBusy}
                className={adminPrimaryButton}
              >
                Reactivate airline
              </button>
            </div>
          </div>
        </section>
      </div>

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
    </div>
  );
}
