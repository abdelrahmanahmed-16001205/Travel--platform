'use client';

import { useMemo } from 'react';

type SeatMapProps = {
  available: string[];
  taken: string[];
  selected: string[];
  max: number;
  onChange: (seats: string[]) => void;
  disabled?: boolean;
};

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function rowOf(seat: string): number {
  return Number(seat.match(/^(\d+)/)?.[1] ?? 0);
}

function letterOf(seat: string): string {
  return seat.slice(-1).toUpperCase();
}

export default function SeatMap({ available, taken, selected, max, onChange, disabled = false }: SeatMapProps) {
  const rows = useMemo(() => {
    const all = Array.from(new Set([...available, ...taken, ...selected]));
    const grouped = new Map<number, string[]>();
    for (const seat of all) {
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
  }, [available, taken, selected]);

  const takenSet = useMemo(() => new Set(taken), [taken]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const toggle = (seat: string) => {
    if (disabled || takenSet.has(seat)) return;
    if (selectedSet.has(seat)) {
      onChange(selected.filter((item) => item !== seat));
      return;
    }
    if (selected.length >= max) return;
    onChange([...selected, seat]);
  };

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">No seat map is available for this cabin.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md border border-slate-300 bg-white" /> Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md bg-blue-600" /> Selected
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-4 w-4 rounded-md bg-slate-200" /> Taken
        </span>
        <span className="ml-auto font-semibold text-slate-700">
          {selected.length} of {max} selected
        </span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="mx-auto w-fit space-y-2">
          {rows.map(({ row, seats }) => (
            <div key={row} className="flex items-center gap-2">
              <span className="w-6 text-right text-xs font-semibold text-slate-400">{row}</span>
              {seats.map((seat) => {
                const isTaken = takenSet.has(seat);
                const isSelected = selectedSet.has(seat);
                const isLastOfAisle = letterOf(seat) === 'C';
                return (
                  <span key={seat} className={isLastOfAisle ? 'mr-4 inline-flex' : 'inline-flex'}>
                    <button
                      type="button"
                      onClick={() => toggle(seat)}
                      disabled={disabled || isTaken}
                      aria-pressed={isSelected}
                      aria-label={`Seat ${seat}${isTaken ? ' (taken)' : ''}`}
                      className={`h-9 w-9 rounded-md text-[11px] font-semibold transition ${
                        isTaken
                          ? 'cursor-not-allowed bg-slate-200 text-slate-400'
                          : isSelected
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'border border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50'
                      } ${disabled && !isTaken ? 'cursor-not-allowed opacity-60' : ''}`}
                    >
                      {seat}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
