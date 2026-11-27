import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-slate-500 sm:flex-row">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-xs text-white">✈</span>
          <span>Travel Platform</span>
        </div>
        <div className="flex flex-wrap justify-center gap-5">
          <Link href="/flights" className="transition hover:text-blue-600">Flights</Link>
          <Link href="/hotels" className="transition hover:text-blue-600">Hotels</Link>
          <Link href="/itineraries/public" className="transition hover:text-blue-600">Itineraries</Link>
          <Link href="/blog" className="transition hover:text-blue-600">Blog</Link>
          <Link href="/favourites" className="transition hover:text-blue-600">Favourites</Link>
        </div>
        <p className="text-xs text-slate-400">© 2026 Travel Platform. All rights reserved.</p>
      </div>
    </footer>
  );
}
