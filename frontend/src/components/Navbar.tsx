'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import NotificationBell from '@/components/NotificationBell';

export default function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const onLogout = async () => {
    setDropdownOpen(false);
    setMenuOpen(false);
    await logout();
    router.push('/login');
  };

  const navLinkClass = (href: string) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    return `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-blue-50 text-blue-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;
  };

  const initials = (user?.name || user?.email || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 transition hover:opacity-85"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-sm text-white shadow-sm">
              ✈
            </span>
            <span>Travel Platform</span>
          </Link>

          <div className="hidden items-center gap-1 md:flex">
            <Link href="/flights" className={navLinkClass('/flights')}>Flights</Link>
            <Link href="/hotels" className={navLinkClass('/hotels')}>Hotels</Link>
            <Link href="/blog" className={navLinkClass('/blog')}>Blog</Link>
            <Link href="/itineraries/public" className={navLinkClass('/itineraries/public')}>Itineraries</Link>

            {user?.role === 'user' && (
              <>
                <Link href="/bookings" className={navLinkClass('/bookings')}>My Bookings</Link>
                <Link href="/bookings/flights" className={navLinkClass('/bookings/flights')}>Flight Bookings</Link>
                <Link href="/bookings/hotels" className={navLinkClass('/bookings/hotels')}>Hotel Bookings</Link>
                <Link href="/itineraries" className={navLinkClass('/itineraries')}>My Itineraries</Link>
                <Link href="/favourites" className={navLinkClass('/favourites')}>Favourites</Link>
              </>
            )}

            {user?.role === 'airline_moderator' && (
              <Link href="/moderator/airline" className={navLinkClass('/moderator/airline')}>Airline Dashboard</Link>
            )}
            {(user?.role === 'hotel_moderator' || user?.role === 'admin') && (
              <Link href="/moderator/hotel" className={navLinkClass('/moderator/hotel')}>Hotel Dashboard</Link>
            )}
            {user?.role === 'admin' && (
              <Link href="/admin" className={navLinkClass('/admin')}>Admin</Link>
            )}
          </div>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
            <NotificationBell />
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 text-sm font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                  {initials}
                </span>
                <span className="max-w-36 truncate">{user.name || user.email}</span>
                <span className={`text-xs text-slate-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}>▾</span>
              </button>

              {dropdownOpen && (
                <div className="animate-fade-in absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                  <div className="border-b border-slate-100 px-4 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.name || 'Account'}</p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                      {user.role.replace('_', ' ')}
                    </span>
                  </div>
                  <Link
                    href="/profile"
                    onClick={() => setDropdownOpen(false)}
                    className="block px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    My Profile
                  </Link>
                  <Link
                    href="/profile/password"
                    onClick={() => setDropdownOpen(false)}
                    className="block px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    Change Password
                  </Link>
                  <Link
                    href="/favourites"
                    onClick={() => setDropdownOpen(false)}
                    className="block px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
                  >
                    Favourites
                  </Link>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={onLogout}
                    className="block w-full px-4 py-2 text-left text-sm font-medium text-red-600 transition hover:bg-red-50"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.98]"
              >
                Register
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 md:hidden"
        >
          <span className="text-lg leading-none">{menuOpen ? '✕' : '☰'}</span>
        </button>
      </nav>

      {menuOpen && (
        <div className="animate-fade-in border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            <Link href="/flights" onClick={() => setMenuOpen(false)} className={navLinkClass('/flights')}>Flights</Link>
            <Link href="/hotels" onClick={() => setMenuOpen(false)} className={navLinkClass('/hotels')}>Hotels</Link>
            <Link href="/blog" onClick={() => setMenuOpen(false)} className={navLinkClass('/blog')}>Blog</Link>
            <Link href="/itineraries/public" onClick={() => setMenuOpen(false)} className={navLinkClass('/itineraries/public')}>Itineraries</Link>
            {user?.role === 'user' && (
              <>
                <Link href="/bookings" onClick={() => setMenuOpen(false)} className={navLinkClass('/bookings')}>My Bookings</Link>
                <Link href="/bookings/flights" onClick={() => setMenuOpen(false)} className={navLinkClass('/bookings/flights')}>Flight Bookings</Link>
                <Link href="/bookings/hotels" onClick={() => setMenuOpen(false)} className={navLinkClass('/bookings/hotels')}>Hotel Bookings</Link>
                <Link href="/itineraries" onClick={() => setMenuOpen(false)} className={navLinkClass('/itineraries')}>My Itineraries</Link>
                <Link href="/favourites" onClick={() => setMenuOpen(false)} className={navLinkClass('/favourites')}>Favourites</Link>
              </>
            )}
            {user?.role === 'airline_moderator' && (
              <Link href="/moderator/airline" onClick={() => setMenuOpen(false)} className={navLinkClass('/moderator/airline')}>Airline Dashboard</Link>
            )}
            {(user?.role === 'hotel_moderator' || user?.role === 'admin') && (
              <Link href="/moderator/hotel" onClick={() => setMenuOpen(false)} className={navLinkClass('/moderator/hotel')}>Hotel Dashboard</Link>
            )}
            {user?.role === 'admin' && (
              <Link href="/admin" onClick={() => setMenuOpen(false)} className={navLinkClass('/admin')}>Admin</Link>
            )}
          </div>
          <div className="mt-4 border-t border-slate-100 pt-4">
            {user ? (
              <div className="flex flex-col gap-2">
                <Link href="/profile" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100">
                  {user.name || user.email}
                </Link>
                <button
                  type="button"
                  onClick={onLogout}
                  className="rounded-lg bg-red-50 px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-100"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Link href="/login" onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg border border-slate-200 py-2 text-center text-sm font-medium text-slate-700">
                  Login
                </Link>
                <Link href="/register" onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg bg-blue-600 py-2 text-center text-sm font-semibold text-white">
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
