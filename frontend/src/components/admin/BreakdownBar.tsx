import type { Tone } from '@/lib/admin';

const BAR_TONE: Record<Tone, string> = {
  neutral: 'bg-slate-400',
  info: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500',
};

export default function BreakdownBar({
  label,
  value,
  max,
  tone = 'info',
  suffix = '',
}: {
  label: string;
  value: number;
  max: number;
  tone?: Tone;
  suffix?: string;
}) {
  const safeMax = Math.max(1, max);
  const percentage = Math.min(100, Math.round((value / safeMax) * 100));
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate text-slate-600">{label}</span>
        <span className="shrink-0 font-semibold text-slate-900">
          {value.toLocaleString('en')}
          {suffix}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${BAR_TONE[tone]} transition-all`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
