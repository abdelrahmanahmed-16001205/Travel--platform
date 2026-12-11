'use client';

import { useMemo, useState } from 'react';
import type { CabinSeatSection } from '@/lib/flights';
import { PLATFORM_CURRENCY } from '@/lib/constants';

type SeatMapProps = {
  available: string[];
  taken: string[];
  selected: string[];
  max: number;
  onChange: (seats: string[]) => void;
  disabled?: boolean;
  cabinName?: string;
  passengerLabels?: string[];
};

type WholePlaneProps = {
  cabins: CabinSeatSection[];
  activeCabin: string;
  selected: string[];
  max: number;
  onChange: (seats: string[]) => void;
  onSwitchCabin?: (cabin: string, initialSeat?: string) => void;
  disabled?: boolean;
  flightNumber?: string;
  routeLabel?: string;
  passengerLabels?: string[];
};

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function rowOf(seat: string): number {
  return Number(seat.match(/^(\d+)/)?.[1] ?? 0);
}

function letterOf(seat: string): string {
  return seat.slice(-1).toUpperCase();
}

function seatPosition(letter: string): 'Window' | 'Middle' | 'Aisle' {
  if (letter === 'A' || letter === 'F') return 'Window';
  if (letter === 'C' || letter === 'D') return 'Aisle';
  return 'Middle';
}

function cabinTheme(category: string) {
  switch (category) {
    case 'First':
      return {
        badge: 'bg-amber-100 text-amber-900 border-amber-300',
        headerBg: 'bg-gradient-to-r from-amber-50 via-amber-100/70 to-amber-50 border-amber-200 text-amber-900',
        seatIdle: 'border-amber-300 bg-amber-50/70 text-amber-900 hover:border-amber-500 hover:bg-amber-100',
        seatSelected: 'bg-amber-600 text-white border-amber-700 shadow-md ring-2 ring-amber-400/50',
        pitch: '78" Lie-Flat Suite',
        perks: 'Private Suite • Chef Dining • 3 Bags',
      };
    case 'Business':
      return {
        badge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
        headerBg: 'bg-gradient-to-r from-indigo-50 via-violet-50 to-indigo-50 border-indigo-200 text-indigo-900',
        seatIdle: 'border-indigo-300 bg-indigo-50/60 text-indigo-900 hover:border-indigo-500 hover:bg-indigo-100',
        seatSelected: 'bg-indigo-600 text-white border-indigo-700 shadow-md ring-2 ring-indigo-400/50',
        pitch: '60" Flat-Bed',
        perks: 'Lounge Access • Priority • 2+ Bags',
      };
    case 'Premium Economy':
      return {
        badge: 'bg-cyan-100 text-cyan-900 border-cyan-300',
        headerBg: 'bg-gradient-to-r from-cyan-50 via-sky-50 to-cyan-50 border-cyan-200 text-cyan-900',
        seatIdle: 'border-cyan-300 bg-cyan-50/50 text-cyan-900 hover:border-cyan-500 hover:bg-cyan-100',
        seatSelected: 'bg-cyan-600 text-white border-cyan-700 shadow-md ring-2 ring-cyan-400/50',
        pitch: '38" Extra Legroom',
        perks: 'Wide Recline • USB-C Power • 2 Bags',
      };
    default:
      return {
        badge: 'bg-blue-100 text-blue-900 border-blue-300',
        headerBg: 'bg-gradient-to-r from-slate-50 via-blue-50/60 to-slate-50 border-slate-200 text-slate-800',
        seatIdle: 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:bg-blue-50',
        seatSelected: 'bg-blue-600 text-white border-blue-700 shadow-md ring-2 ring-blue-400/50',
        pitch: '32" Comfort Pitch',
        perks: 'Wi-Fi Ready • USB Power • In-Seat Screen',
      };
  }
}

function groupRows(seatsList: string[]) {
  const grouped = new Map<number, string[]>();
  for (const seat of seatsList) {
    const row = rowOf(seat);
    if (!row) continue;
    grouped.set(row, [...(grouped.get(row) ?? []), seat]);
  }
  return [...grouped.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([row, seats]) => ({
      row,
      seats: [...seats].sort((a, b) => LETTERS.indexOf(letterOf(a)) - LETTERS.indexOf(letterOf(b))),
    }));
}

function autoPickSeats(
  available: string[],
  max: number,
  preference: 'window' | 'aisle' | 'together',
): string[] {
  if (max <= 0 || available.length === 0) return [];
  const availSet = new Set(available);
  const rows = groupRows(available);

  if (preference === 'together' && max > 1) {
    for (const { seats } of rows) {
      for (const group of [
        ['A', 'B', 'C'],
        ['D', 'E', 'F'],
      ]) {
        const block = seats.filter((s) => group.includes(letterOf(s)));
        if (block.length >= max) return block.slice(0, max);
      }
      if (seats.length >= max) return seats.slice(0, max);
    }
  }

  const wantedLetters = preference === 'window' ? ['A', 'F'] : preference === 'aisle' ? ['C', 'D'] : LETTERS;
  const preferred = available.filter((s) => wantedLetters.includes(letterOf(s)) && availSet.has(s));
  const pool = [...preferred, ...available.filter((s) => !preferred.includes(s))];
  return pool.slice(0, max);
}

const CABIN_ORDER = ['First', 'Business', 'Premium Economy', 'Economy'];

export function WholePlaneSeatMap({
  cabins,
  activeCabin,
  selected,
  max,
  onChange,
  onSwitchCabin,
  disabled = false,
  flightNumber,
  routeLabel,
  passengerLabels,
}: WholePlaneProps) {
  const [hovered, setHovered] = useState<{ seat: string; cabin: string; price: number; deckRow: number } | null>(null);

  const orderedCabins = useMemo(() => {
    return [...cabins].sort((a, b) => {
      const ia = CABIN_ORDER.indexOf(a.category);
      const ib = CABIN_ORDER.indexOf(b.category);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [cabins]);

  const activeCabinObj = orderedCabins.find((c) => c.category === activeCabin) ?? orderedCabins[0];
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  // Compute continuous deck row numbers across the entire plane (1..N)
  const sections = useMemo(() => {
    return orderedCabins.reduce<
      Array<{
        cabin: CabinSeatSection;
        startDeckRow: number;
        rows: Array<{ row: number; deckRow: number; seats: string[] }>;
      }>
    >((acc, cabin) => {
      const prev = acc[acc.length - 1];
      const startDeckRow = prev ? prev.startDeckRow + prev.rows.length : 1;
      const rawRows = groupRows(cabin.allSeats);
      const rows = rawRows.map((item, idx) => ({
        row: item.row,
        deckRow: startDeckRow + idx,
        seats: item.seats,
      }));
      acc.push({ cabin, startDeckRow, rows });
      return acc;
    }, []);
  }, [orderedCabins]);

  const totalDeckRows = sections.reduce((sum, s) => sum + s.rows.length, 0);
  const wingStartDeckRow = Math.max(3, Math.floor(totalDeckRows * 0.36));
  const wingEndDeckRow = Math.min(totalDeckRows - 1, Math.ceil(totalDeckRows * 0.68));

  const toggleSeat = (cabinName: string, seat: string, isTaken: boolean) => {
    if (disabled || isTaken) return;

    if (cabinName !== activeCabin) {
      if (onSwitchCabin) {
        onSwitchCabin(cabinName, seat);
      }
      return;
    }

    if (selectedSet.has(seat)) {
      onChange(selected.filter((s) => s !== seat));
      return;
    }
    if (selected.length >= max) {
      // Replace the oldest selected seat for effortless 1-click switching when max === 1 or full
      onChange([...selected.slice(1), seat]);
      return;
    }
    onChange([...selected, seat]);
  };

  const inspectTarget = hovered ?? (
    selected.length > 0 && activeCabinObj
      ? {
          seat: selected[selected.length - 1],
          cabin: activeCabinObj.category,
          price: activeCabinObj.price,
          deckRow:
            sections
              .find((s) => s.cabin.category === activeCabinObj.category)
              ?.rows.find((r) => r.seats.includes(selected[selected.length - 1]))?.deckRow ??
            rowOf(selected[selected.length - 1]),
        }
      : null
  );

  return (
    <div className="space-y-5">
      {/* Cabin Quick Selector + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {orderedCabins.map((c) => {
            const isActive = c.category === activeCabin;
            const theme = cabinTheme(c.category);
            return (
              <button
                key={c.category}
                type="button"
                onClick={() => onSwitchCabin?.(c.category)}
                disabled={!onSwitchCabin && !isActive}
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                    : onSwitchCabin
                      ? `${theme.badge} hover:opacity-90`
                      : 'border-slate-200 bg-white text-slate-400 opacity-70'
                }`}
              >
                <span>{c.category}</span>
                <span className={isActive ? 'text-blue-100' : 'opacity-75'}>{PLATFORM_CURRENCY} {c.price.toLocaleString()}</span>
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${isActive ? 'bg-white/20 text-white' : 'bg-white/80'}`}>
                  {c.seatsRemaining} left
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-4 w-4 rounded border border-slate-300 bg-white" /> Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-4 w-4 rounded bg-blue-600" /> Your Seat
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-4 w-4 rounded bg-slate-200" /> Occupied
          </span>
        </div>
      </div>

      {/* Passenger Seat Pills + Smart Auto-Pick */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {Array.from({ length: max }, (_, idx) => {
            const assignedSeat = selected[idx];
            const label = passengerLabels?.[idx] || `Passenger ${idx + 1}`;
            return (
              <div
                key={idx}
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                  assignedSeat
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-dashed border-slate-300 bg-slate-50 text-slate-500'
                }`}
              >
                <span className="max-w-32 truncate">{label}</span>
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-bold shadow-2xs">
                  {assignedSeat ?? 'Pick seat'}
                </span>
              </div>
            );
          })}
        </div>

        {activeCabinObj && !disabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Quick pick:</span>
            <button
              type="button"
              onClick={() => onChange(autoPickSeats(activeCabinObj.available, max, 'window'))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
            >
              🪟 Window
            </button>
            <button
              type="button"
              onClick={() => onChange(autoPickSeats(activeCabinObj.available, max, 'aisle'))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
            >
              🚶 Aisle
            </button>
            {max > 1 && (
              <button
                type="button"
                onClick={() => onChange(autoPickSeats(activeCabinObj.available, max, 'together'))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                👥 Sit Together
              </button>
            )}
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Split: Whole Aircraft Blueprint + Live Seat Inspector */}
      <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-gradient-to-b from-sky-50/70 via-slate-100/70 to-sky-50/70 p-4 sm:p-6">
          <div className="relative mx-auto w-fit min-w-[330px]">
            {/* Cockpit / Nose Cone */}
            <div className="mx-auto flex w-[280px] flex-col items-center">
              <div className="relative flex h-24 w-56 flex-col items-center justify-end overflow-hidden rounded-t-[110px] border-x-2 border-t-2 border-slate-300 bg-gradient-to-b from-white to-slate-50 pb-3 shadow-sm">
                {/* Cockpit Windshields */}
                <div className="mb-2 flex gap-1.5">
                  <div className="h-4 w-9 -skew-x-12 rounded-tl-xl border border-slate-700 bg-slate-800/90" />
                  <div className="h-4 w-9 skew-x-12 rounded-tr-xl border border-slate-700 bg-slate-800/90" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {flightNumber ? `${flightNumber} · ` : ''}Flight Deck
                </p>
                {routeLabel && <p className="text-[11px] font-semibold text-blue-700">{routeLabel}</p>}
              </div>
            </div>

            {/* Fuselage Body with Wings */}
            <div className="relative mx-auto w-fit rounded-b-[48px] border-2 border-slate-300 bg-white px-4 py-4 shadow-md sm:px-6">
              {/* Galley header */}
              <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <span>🚪 Exit L1</span>
                <span>☕ Forward Galley</span>
                <span>Exit R1 🚪</span>
              </div>

              <div className="space-y-4">
                {sections.map(({ cabin, rows }, secIdx) => {
                  const isActiveCabin = cabin.category === activeCabin;
                  const takenSet = new Set(cabin.taken);
                  const theme = cabinTheme(cabin.category);
                  const isInteractive = isActiveCabin || Boolean(onSwitchCabin);

                  return (
                    <div
                      key={cabin.category}
                      className={`rounded-2xl border p-3 transition ${
                        isActiveCabin
                          ? 'border-blue-300 bg-blue-50/20 shadow-xs'
                          : 'border-slate-200/80 bg-slate-50/40'
                      }`}
                    >
                      {/* Cabin Banner */}
                      <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${theme.headerBg}`}>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider">{cabin.category}</span>
                            {isActiveCabin && (
                              <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                Active Cabin
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] opacity-80">{theme.pitch} · {theme.perks}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold">{PLATFORM_CURRENCY} {cabin.price.toLocaleString()}</p>
                          <p className="text-[10px] opacity-75">{cabin.seatsRemaining} open</p>
                        </div>
                      </div>

                      {/* Column Letters Header */}
                      <div className="mb-1.5 flex items-center justify-center gap-1.5 text-[10px] font-bold text-slate-400">
                        <span className="w-6" />
                        {['A', 'B', 'C'].map((l) => (
                          <span key={l} className="w-9 text-center">{l}</span>
                        ))}
                        <span className="w-6 text-center text-[9px] uppercase tracking-widest text-slate-300">Aisle</span>
                        {['D', 'E', 'F'].map((l) => (
                          <span key={l} className="w-9 text-center">{l}</span>
                        ))}
                      </div>

                      {/* Seat Rows */}
                      <div className="space-y-1.5">
                        {rows.map(({ row, deckRow, seats }) => {
                          const isWingRow = deckRow >= wingStartDeckRow && deckRow <= wingEndDeckRow;
                          const isExitRow = deckRow === wingStartDeckRow || (cabin.category === 'Economy' && row === 1);

                          return (
                            <div key={`${cabin.category}-${row}`} className="relative">
                              {/* Wing visual bars on wing rows */}
                              {isWingRow && (
                                <>
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -left-16 top-1/2 hidden h-7 w-12 -translate-y-1/2 -skew-y-12 rounded-l-lg border-y border-l border-slate-300 bg-gradient-to-l from-slate-200 to-slate-100 sm:block"
                                  />
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute -right-16 top-1/2 hidden h-7 w-12 -translate-y-1/2 skew-y-12 rounded-r-lg border-y border-r border-slate-300 bg-gradient-to-r from-slate-200 to-slate-100 sm:block"
                                  />
                                </>
                              )}

                              {isExitRow && (
                                <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                                  <span>◀ Exit Row</span>
                                  <span>Extra Legroom</span>
                                  <span>Exit Row ▶</span>
                                </div>
                              )}

                              <div className="flex items-center justify-center gap-1.5">
                                <span className="w-6 text-right font-mono text-[11px] font-semibold text-slate-400">
                                  {deckRow}
                                </span>

                                {['A', 'B', 'C'].map((letter) => {
                                  const seatId = seats.find((s) => letterOf(s) === letter);
                                  if (!seatId) return <span key={letter} className="h-9 w-9" />;
                                  const isTaken = takenSet.has(seatId);
                                  const isSelected = isActiveCabin && selectedSet.has(seatId);
                                  return (
                                    <button
                                      key={seatId}
                                      type="button"
                                      onClick={() => toggleSeat(cabin.category, seatId, isTaken)}
                                      onMouseEnter={() =>
                                        setHovered({ seat: seatId, cabin: cabin.category, price: cabin.price, deckRow })
                                      }
                                      disabled={disabled || isTaken || !isInteractive}
                                      aria-pressed={isSelected}
                                      aria-label={`${cabin.category} Seat ${seatId} (Row ${deckRow})${isTaken ? ' occupied' : ''}`}
                                      className={`group relative flex h-9 w-9 flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition duration-150 ${
                                        isTaken
                                          ? 'cursor-not-allowed border-slate-200 bg-slate-200 text-slate-400'
                                          : isSelected
                                            ? `${theme.seatSelected} scale-105`
                                            : isInteractive
                                              ? `${theme.seatIdle} hover:-translate-y-0.5 hover:shadow-xs`
                                              : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                                      }`}
                                    >
                                      <span className="leading-none">{seatId}</span>
                                      <span className="mt-0.5 h-0.5 w-4 rounded-full bg-current opacity-35" />
                                    </button>
                                  );
                                })}

                                {/* Center Aisle */}
                                <div className="flex w-6 items-center justify-center">
                                  <span className="h-5 w-1 rounded-full bg-slate-200/80" />
                                </div>

                                {['D', 'E', 'F'].map((letter) => {
                                  const seatId = seats.find((s) => letterOf(s) === letter);
                                  if (!seatId) return <span key={letter} className="h-9 w-9" />;
                                  const isTaken = takenSet.has(seatId);
                                  const isSelected = isActiveCabin && selectedSet.has(seatId);
                                  return (
                                    <button
                                      key={seatId}
                                      type="button"
                                      onClick={() => toggleSeat(cabin.category, seatId, isTaken)}
                                      onMouseEnter={() =>
                                        setHovered({ seat: seatId, cabin: cabin.category, price: cabin.price, deckRow })
                                      }
                                      disabled={disabled || isTaken || !isInteractive}
                                      aria-pressed={isSelected}
                                      aria-label={`${cabin.category} Seat ${seatId} (Row ${deckRow})${isTaken ? ' occupied' : ''}`}
                                      className={`group relative flex h-9 w-9 flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition duration-150 ${
                                        isTaken
                                          ? 'cursor-not-allowed border-slate-200 bg-slate-200 text-slate-400'
                                          : isSelected
                                            ? `${theme.seatSelected} scale-105`
                                            : isInteractive
                                              ? `${theme.seatIdle} hover:-translate-y-0.5 hover:shadow-xs`
                                              : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                                      }`}
                                    >
                                      <span className="leading-none">{seatId}</span>
                                      <span className="mt-0.5 h-0.5 w-4 rounded-full bg-current opacity-35" />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {secIdx < sections.length - 1 && (
                        <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1 text-[10px] font-medium text-slate-500">
                          <span>🚻 Lavatory</span>
                          <span>• Cabin Divider •</span>
                          <span>Galley ☕</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Aft Galley */}
              <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <span>🚪 Aft Exit L</span>
                <span>🚻 Aft Lavatories</span>
                <span>Aft Exit R 🚪</span>
              </div>
            </div>

            {/* Tail Empennage */}
            <div className="mx-auto flex flex-col items-center">
              <div className="h-8 w-28 rounded-b-3xl border-x-2 border-b-2 border-slate-300 bg-slate-100" />
              <div className="h-6 w-3 rounded-b-full bg-slate-300" />
            </div>
          </div>
        </div>

        {/* Live Seat Inspector Side Panel */}
        <aside className="flex flex-col gap-4">
          <div className="sticky top-20 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Seat Inspector</p>
              <h3 className="mt-1 text-base font-bold text-slate-900">
                {inspectTarget ? `Seat ${inspectTarget.seat} · Deck Row ${inspectTarget.deckRow}` : 'Hover or press any seat'}
              </h3>
            </div>

            {inspectTarget ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="text-slate-500">Cabin Class</span>
                  <span className="font-semibold text-slate-900">{inspectTarget.cabin}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="text-slate-500">Position</span>
                  <span className="font-semibold text-slate-900">{seatPosition(letterOf(inspectTarget.seat))}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
                  <span className="text-slate-500">Legroom</span>
                  <span className="font-semibold text-slate-900">{cabinTheme(inspectTarget.cabin).pitch}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-blue-50 px-3 py-2.5">
                  <span className="text-blue-700">Cabin Fare</span>
                  <span className="font-bold text-blue-800">{PLATFORM_CURRENCY} {inspectTarget.price.toLocaleString()}</span>
                </div>
                {inspectTarget.cabin !== activeCabin && onSwitchCabin && (
                  <button
                    type="button"
                    onClick={() => onSwitchCabin(inspectTarget.cabin, inspectTarget.seat)}
                    className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                  >
                    Switch to {inspectTarget.cabin} ({PLATFORM_CURRENCY} {inspectTarget.price.toLocaleString()})
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-500">
                Tap any available seat inside the airplane cabin map to assign it. You can also click seats in other cabins to compare legroom and fare tiers.
              </p>
            )}

            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">Selected ({selected.length}/{max})</span>
                <span className="font-mono font-bold text-blue-700">
                  {selected.length > 0 ? selected.join(', ') : 'None yet'}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Backward-compatible single-cabin SeatMap component using the airplane cabin UI. */
export default function SeatMap({
  available,
  taken,
  selected,
  max,
  onChange,
  disabled = false,
  cabinName = 'Economy',
  passengerLabels,
}: SeatMapProps) {
  const allSeats = useMemo(
    () => Array.from(new Set([...available, ...taken, ...selected])),
    [available, taken, selected],
  );

  if (allSeats.length === 0) {
    return <p className="text-sm text-slate-500">No seat map is available for this cabin.</p>;
  }

  const singleCabin: CabinSeatSection = {
    category: cabinName,
    price: 0,
    seats: allSeats.length,
    seatsRemaining: available.length,
    freeBags: 1,
    bagWeightKg: 23,
    allSeats,
    taken,
    available,
  };

  return (
    <WholePlaneSeatMap
      cabins={[singleCabin]}
      activeCabin={cabinName}
      selected={selected}
      max={max}
      onChange={onChange}
      disabled={disabled}
      passengerLabels={passengerLabels}
    />
  );
}
