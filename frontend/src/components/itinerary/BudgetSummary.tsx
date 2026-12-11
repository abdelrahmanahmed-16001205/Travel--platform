'use client';
import { CURRENCIES } from '@/lib/constants';
import { formatDate, formatMoney, type ItineraryBudgetResponse } from '@/lib/itinerary';
import Loading from '../Loading';
import ErrorBox from '../ErrorBox';

type Props = {
  budget: ItineraryBudgetResponse | null;
  currency: string;
  onCurrencyChange: (currency: string) => void;
  loading?: boolean;
  error?: string;
};

export default function BudgetSummary({ budget, currency, onCurrencyChange, loading, error }: Props) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Budget summary</h2>
          <p className="text-sm text-slate-500">Converted live with the platform exchange rates.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          Currency
          <select
            value={currency}
            onChange={(event) => onCurrencyChange(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CURRENCIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.code} - {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ErrorBox message={error ?? ''} />

      {loading ? (
        <Loading text="Converting budget..." />
      ) : !budget ? (
        <p className="mt-4 text-sm text-slate-500">No budget summary is available yet.</p>
      ) : (
        <div className="mt-5 space-y-5">
          <div className="rounded-2xl bg-blue-50 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Total trip cost</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-blue-900">
              {formatMoney(budget.total, budget.currency)}
            </p>
            <p className="mt-1 text-xs text-blue-700">
              All amounts converted to {budget.currency}
              {budget.rateDate ? ` · Rate date: ${formatDate(budget.rateDate)}` : ''}.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(budget.categories).length === 0 ? (
              <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600">
                <p className="font-semibold text-slate-800">No costs recorded yet.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Money is added automatically as soon as you add an <strong>Activity cost</strong>, a <strong>Budget item</strong> (Food, Accommodation, In-city transport), an <strong>Intercity transport</strong> entry inside any Day card above, or attach a confirmed <strong>Flight / Hotel booking</strong> below.
                </p>
              </div>
            ) : (
              Object.entries(budget.categories).map(([category, amount]) => (
                <div key={category} className="rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{category}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{formatMoney(amount, budget.currency)}</p>
                </div>
              ))
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">Per-day breakdown</h3>
            {Object.keys(budget.byDay).length === 0 ? (
              <p className="text-sm text-slate-500">Add budget items or activities to see a daily breakdown.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Day</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Converted total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(budget.byDay)
                      .sort(([a], [b]) => Number(a) - Number(b))
                      .map(([day, amount]) => (
                        <tr key={day}>
                          <td className="px-4 py-2.5 text-slate-700">Day {day}</td>
                          <td className="px-4 py-2.5 text-right font-medium text-slate-900">
                            {formatMoney(amount, budget.currency)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
