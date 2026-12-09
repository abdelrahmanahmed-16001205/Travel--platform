export default function SuccessBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      className="animate-fade-in flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
      role="status"
    >
      <span className="mt-0.5 shrink-0 font-bold">✓</span>
      <span>{message}</span>
    </div>
  );
}
