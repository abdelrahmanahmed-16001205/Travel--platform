export default function EmptyState({ text = 'Nothing here yet' }: { text?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
      <p className="text-sm font-medium text-slate-500">{text}</p>
    </div>
  );
}
