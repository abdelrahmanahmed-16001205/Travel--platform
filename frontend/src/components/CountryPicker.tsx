'use client';
import { useMemo, useState } from 'react';
import { countryName } from '@/lib/itinerary';

type Props = {
  label: string;
  value: string[];
  options: string[];
  onChange: (next: string[]) => void;
  hint?: string;
  disabled?: boolean;
};

export default function CountryPicker({ label, value, options, onChange, hint, disabled }: Props) {
  const [search, setSearch] = useState('');
  const all = useMemo(() => [...new Set([...options, ...value])].sort(), [options, value]);
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (code) => code.toLowerCase().includes(needle) || countryName(code).toLowerCase().includes(needle),
    );
  }, [all, search]);

  const toggle = (code: string) => {
    if (disabled) return;
    onChange(value.includes(code) ? value.filter((item) => item !== code) : [...value, code]);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        <span className="text-xs text-slate-500">{value.length} selected</span>
      </div>
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search countries..."
        disabled={disabled}
        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
      />
      <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
        {filtered.length === 0 ? (
          <p className="px-2 py-3 text-sm text-slate-500">No matching countries.</p>
        ) : (
          <div className="grid gap-1 sm:grid-cols-2">
            {filtered.map((code) => {
              const selected = value.includes(code);
              return (
                <label
                  key={code}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition ${
                    selected ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggle(code)}
                    disabled={disabled}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span className="truncate">{countryName(code)}</span>
                  <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {code}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((code) => (
            <span
              key={code}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
            >
              {countryName(code)}
              <button
                type="button"
                onClick={() => toggle(code)}
                disabled={disabled}
                aria-label={`Remove ${countryName(code)}`}
                className="text-blue-500 transition hover:text-blue-800 disabled:opacity-50"
              >
                x
              </button>
            </span>
          ))}
        </div>
      )}
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}
