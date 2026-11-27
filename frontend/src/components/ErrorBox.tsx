export default function ErrorBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      className="animate-fade-in flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      role="alert"
    >
      <span className="mt-0.5 shrink-0 font-bold">⚠</span>
      <span>{message}</span>
    </div>
  );
}
