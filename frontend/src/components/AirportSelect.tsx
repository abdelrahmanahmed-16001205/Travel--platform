'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DESTINATIONS, destinationByCode } from '@/lib/destinations';

export type AirportOption = {
  code: string;
  name: string;
  city?: string;
  country?: string;
  timeZone?: string;
};

export default function AirportSelect({
  label,
  value,
  onChange,
  airports,
  placeholder = 'City, country or IATA code',
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  airports?: AirportOption[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    const byCode = new Map<string, { code: string; name: string; city: string; country: string; flag: string }>();
    for (const d of DESTINATIONS) {
      byCode.set(d.code, { code: d.code, name: `${d.city} Airport`, city: d.city, country: d.country, flag: d.flag });
    }
    for (const a of airports ?? []) {
      const code = a.code.toUpperCase();
      const known = destinationByCode(code);
      byCode.set(code, {
        code,
        name: a.name,
        city: known?.city ?? a.city ?? code,
        country: known?.country ?? a.country ?? '',
        flag: known?.flag ?? '✈',
      });
    }
    return [...byCode.values()];
  }, [airports]);

  const current = options.find((o) => o.code === value.toUpperCase());

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((o) =>
      [o.code, o.city, o.country, o.name].some((v) => v.toLowerCase().includes(needle)),
    );
  }, [options, query]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm transition hover:border-blue-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
      >
        {current ? (
          <span className="flex min-w-0 items-center gap-2">
            <span>{current.flag}</span>
            <span className="truncate font-semibold text-slate-900">{current.city}</span>
            <span className="shrink-0 rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-xs font-bold text-blue-700">
              {current.code}
            </span>
          </span>
        ) : (
          <span className="truncate text-slate-400">{placeholder}</span>
        )}
        <span className="text-xs text-slate-400">▾</span>
      </button>

      {open && (
        <div className="animate-fade-in absolute left-0 right-0 z-50 mt-1.5 min-w-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type city, country, or code (e.g. DXB)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          <ul className="max-h-64 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-slate-500">No airports match &ldquo;{query}&rdquo;</li>
            ) : (
              filtered.map((opt) => {
                const selected = opt.code === value.toUpperCase();
                return (
                  <li key={opt.code}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.code);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                        selected ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-base">{opt.flag}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-slate-900">
                            {opt.city}{opt.country ? `, ${opt.country}` : ''}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500">{opt.name}</span>
                        </span>
                      </span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                        {opt.code}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
