'use client';
/* eslint-disable @next/next/no-img-element */

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api, assetUrl } from '@/lib/api';
import {
  DESTINATIONS,
  defaultTravelDate,
  localClock,
  projectGeo,
  type DestinationInfo,
  type Region,
} from '@/lib/destinations';
import { formatTime, formatDuration, type Flight } from '@/lib/flights';
import { cityName, formatMoney, type Itinerary } from '@/lib/itinerary';
import { PLATFORM_CURRENCY } from '@/lib/constants';

type HotelCard = {
  _id: string;
  name: string;
  city: string;
  country: string;
  stars?: number;
  averageRating?: number;
  ratingCount?: number;
  cheapestRoomPrice?: number;
  photos?: string[];
  amenities?: string[];
};

const CONTINENT_POLYGONS: Array<[number, number][]> = [
  [
    [70, -165], [71, -150], [69, -135], [72, -120], [74, -95], [68, -82], [62, -75],
    [53, -56], [47, -53], [44, -66], [41, -70], [35, -76], [25, -80], [29, -84],
    [29, -95], [20, -96], [21, -87], [16, -88], [9, -83], [8, -78], [15, -93],
    [22, -106], [32, -117], [38, -123], [48, -125], [58, -137], [60, -150], [64, -166],
  ],
  [[78, -72], [82, -45], [81, -18], [73, -22], [66, -37], [60, -44], [66, -53], [74, -58]],
  [
    [11, -75], [10, -62], [5, -52], [0, -50], [-6, -35], [-15, -39], [-23, -42],
    [-34, -53], [-42, -64], [-54, -68], [-52, -74], [-40, -73], [-18, -71], [-5, -81], [5, -77],
  ],
  [
    [36, -9], [43, -9], [44, -2], [48, -5], [51, 2], [54, 8], [57, 9], [55, 13],
    [60, 5], [65, 12], [70, 20], [70, 30], [66, 40], [56, 42], [46, 39], [45, 29],
    [41, 29], [38, 24], [40, 18], [44, 13], [40, 18], [38, 15], [42, 12], [44, 9], [41, 2], [36, -5],
  ],
  [[50, -5.5], [54, -5], [58.5, -5], [58, -2], [53, 1.5], [51, 1.5]],
  [
    [36, -6], [37, 10], [32, 15], [31, 32], [22, 37], [12, 44], [11, 51], [2, 45],
    [-10, 40], [-25, 33], [-34, 26], [-34, 18], [-22, 14], [-6, 12], [4, 9], [5, -8], [15, -17], [28, -13],
  ],
  [
    [41, 29], [42, 41], [37, 45], [30, 48], [26, 56], [22, 59], [13, 45], [20, 40],
    [31, 34], [37, 36], [46, 39], [56, 42], [68, 50], [72, 75], [75, 105], [71, 140],
    [66, 175], [58, 162], [53, 141], [42, 131], [35, 129], [38, 122], [31, 122],
    [22, 114], [18, 106], [10, 105], [13, 101], [2, 104], [8, 98], [17, 96],
    [22, 91], [16, 81], [8, 77], [20, 72], [25, 66], [27, 57],
  ],
  [[31, 130], [35, 136], [40, 141], [44, 145], [41, 140], [35, 140], [33, 132]],
  [[5, 95], [-6, 105], [-8, 114], [-6, 107], [1, 103]],
  [[6, 116], [1, 118], [-3, 115], [-2, 110], [2, 110]],
  [
    [-12, 130], [-11, 142], [-20, 149], [-28, 153], [-37, 150], [-38, 141],
    [-34, 135], [-33, 125], [-34, 115], [-22, 114], [-15, 124],
  ],
  [[-35, 174], [-41, 176], [-46, 168], [-42, 171], [-37, 174]],
];

function polygonToPath(coords: [number, number][]): string {
  return (
    coords
      .map(([lat, lon], idx) => {
        const [x, y] = projectGeo(lat, lon);
        return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ') + ' Z'
  );
}

function arcPath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const lift = Math.min(95, Math.max(16, dist * 0.25));
  return `M${x1},${y1} Q${mx},${Math.max(10, my - lift)} ${x2},${y2}`;
}

const REGIONS: Array<'All' | Region> = ['All', 'Middle East & Africa', 'Europe', 'Americas', 'Asia-Pacific'];

const REGION_VIEWS: Record<'All' | Region, { zoom: number; cx: number; cy: number }> = {
  All: { zoom: 1.45, cx: 550, cy: 205 },
  'Middle East & Africa': { zoom: 3.1, cx: 610, cy: 185 },
  Europe: { zoom: 3.5, cx: 525, cy: 120 },
  Americas: { zoom: 2.8, cx: 295, cy: 145 },
  'Asia-Pacific': { zoom: 2.1, cx: 830, cy: 235 },
};

const FALLBACK_HOTEL_PHOTO = '/hotel-photos/palace-pool.svg';
const emptySubscribe = () => () => {};

export default function WorldExplorerMap({
  initialDestination = 'DXB',
  initialOrigin = 'CAI',
}: {
  initialDestination?: string;
  initialOrigin?: string;
}) {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [region, setRegion] = useState<'All' | Region>('All');
  const [originCode, setOriginCode] = useState(initialOrigin);
  const [selectedCode, setSelectedCode] = useState(initialDestination);
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);
  const [travelDate, setTravelDate] = useState(() => defaultTravelDate(1));

  // Map Zoom & Pan state (default slightly zoomed in so hubs are crystal-clear)
  const [zoom, setZoom] = useState(1.45);
  const [center, setCenter] = useState<{ x: number; y: number }>({ x: 550, y: 205 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origCx: number; origCy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [hotels, setHotels] = useState<HotelCard[]>([]);
  const [hotelsLoading, setHotelsLoading] = useState(false);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'hotels' | 'flights'>('overview');

  const selected = useMemo(
    () => DESTINATIONS.find((d) => d.code === selectedCode) ?? DESTINATIONS[0],
    [selectedCode],
  );
  const origin = useMemo(
    () => DESTINATIONS.find((d) => d.code === originCode) ?? DESTINATIONS[0],
    [originCode],
  );

  const visibleDestinations = useMemo(
    () => (region === 'All' ? DESTINATIONS : DESTINATIONS.filter((d) => d.region === region)),
    [region],
  );

  const continentPaths = useMemo(() => CONTINENT_POLYGONS.map(polygonToPath), []);

  const viewBox = useMemo(() => {
    const w = 1000 / zoom;
    const h = 500 / zoom;
    const minX = Math.max(0, Math.min(1000 - w, center.x - w / 2));
    const minY = Math.max(0, Math.min(500 - h, center.y - h / 2));
    return { minX, minY, w, h, str: `${minX} ${minY} ${w} ${h}` };
  }, [zoom, center]);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      setHotelsLoading(true);
      api<{ items?: HotelCard[] }>(`/hotels/search?country=${encodeURIComponent(selected.countryCode)}&limit=4`)
        .then((res) => {
          if (alive) setHotels(res.items ?? []);
        })
        .catch(() => {
          if (alive) setHotels([]);
        })
        .finally(() => {
          if (alive) setHotelsLoading(false);
        });

      api<{ items?: Itinerary[] }>(`/itineraries/public?country=${encodeURIComponent(selected.countryCode)}`)
        .then((res) => {
          if (alive) setItineraries((res.items ?? []).slice(0, 3));
        })
        .catch(() => {
          if (alive) setItineraries([]);
        });
    });

    return () => {
      alive = false;
    };
  }, [selected.countryCode]);

  useEffect(() => {
    let alive = true;
    const effectiveOrigin = origin.code === selected.code ? (selected.code === 'CAI' ? 'DXB' : 'CAI') : origin.code;
    void Promise.resolve().then(() => {
      if (!alive) return;
      setFlightsLoading(true);
      const params = new URLSearchParams({
        departureAirport: effectiveOrigin,
        arrivalAirport: selected.code,
        date: travelDate,
        passengers: '1',
        sort: 'price',
        limit: '4',
      });
      api<{ items?: Flight[] }>(`/flights/search?${params.toString()}`)
        .then((res) => {
          if (alive) setFlights(res.items ?? []);
        })
        .catch(() => {
          if (alive) setFlights([]);
        })
        .finally(() => {
          if (alive) setFlightsLoading(false);
        });
    });
    return () => {
      alive = false;
    };
  }, [origin.code, selected.code, travelDate]);

  const effectiveOrigin = origin.code === selected.code ? (selected.code === 'CAI' ? 'DXB' : 'CAI') : origin.code;
  const [origX, origY] = projectGeo(
    DESTINATIONS.find((d) => d.code === effectiveOrigin)?.lat ?? 30,
    DESTINATIONS.find((d) => d.code === effectiveOrigin)?.lon ?? 31,
  );
  const [destX, destY] = projectGeo(selected.lat, selected.lon);

  const selectDestination = (dest: DestinationInfo, focus = false) => {
    setSelectedCode(dest.code);
    if (focus) {
      const [px, py] = projectGeo(dest.lat, dest.lon);
      setCenter({ x: px, y: py });
      setZoom((z) => Math.max(z, 2.6));
    }
  };

  const handleRegion = (r: 'All' | Region) => {
    setRegion(r);
    const v = REGION_VIEWS[r];
    setZoom(v.zoom);
    setCenter({ x: v.cx, y: v.cy });
  };

  const zoomBy = (factor: number) => {
    setZoom((z) => Math.min(5.5, Math.max(1, Math.round(z * factor * 100) / 100)));
  };

  const onMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-pin="true"]')) return;
    setDragging({ startX: e.clientX, startY: e.clientY, origCx: center.x, origCy: center.y });
  };

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = ((e.clientX - dragging.startX) / rect.width) * viewBox.w;
    const dy = ((e.clientY - dragging.startY) / rect.height) * viewBox.h;
    setCenter({
      x: Math.max(0, Math.min(1000, dragging.origCx - dx)),
      y: Math.max(0, Math.min(500, dragging.origCy - dy)),
    });
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.2 : 0.85);
  };

  const pinScale = 1 / Math.pow(zoom, 0.65);

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-900 px-5 py-4 text-white sm:px-7">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
            🌍 Interactive World Explorer
          </span>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">
            Click any country to explore flights, hotels & insider guides
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-sky-100">
            <span>Flying from:</span>
            <select
              value={originCode}
              onChange={(e) => setOriginCode(e.target.value)}
              className="rounded-lg bg-slate-800 px-2 py-1 text-xs font-bold text-white focus:outline-none"
            >
              {DESTINATIONS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.flag} {d.city} ({d.code})
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Region Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 sm:px-7">
        <div className="flex flex-wrap gap-1.5">
          {REGIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => handleRegion(r)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                region === r
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Scroll or use + / − to zoom · Drag to pan · {Math.round(zoom * 100)}%
        </p>
      </div>

      {/* Main Split: Vector World Map + Live Country Panel */}
      <div className="grid lg:grid-cols-[1.35fr_1fr]">
        {/* Interactive Map Canvas */}
        <div className="relative flex flex-col justify-between bg-gradient-to-b from-slate-950 via-slate-900 to-blue-950 p-4 sm:p-6">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60">
            {/* Zoom & Pan Floating Controls */}
            <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-slate-900/90 p-1.5 shadow-lg backdrop-blur-xs">
              <button
                type="button"
                onClick={() => zoomBy(1.35)}
                title="Zoom in"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-base font-bold text-white transition hover:bg-white/15"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => zoomBy(0.75)}
                title="Zoom out"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-base font-bold text-white transition hover:bg-white/15"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => selectDestination(selected, true)}
                title="Focus selected destination"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-amber-300 transition hover:bg-white/15"
              >
                🎯
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setCenter({ x: 500, y: 250 });
                }}
                title="Full world view"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[10px] font-bold text-sky-200 transition hover:bg-white/15"
              >
                All
              </button>
            </div>

            <svg
              ref={svgRef}
              viewBox={viewBox.str}
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={() => setDragging(null)}
              onMouseLeave={() => setDragging(null)}
              onWheel={onWheel}
              className={`h-[340px] w-full select-none sm:h-[420px] ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              role="img"
              aria-label="Interactive world travel map"
            >
              <defs>
                <radialGradient id="oceanGlow" cx="50%" cy="45%" r="60%">
                  <stop offset="0%" stopColor="#0f294a" />
                  <stop offset="100%" stopColor="#060d1f" />
                </radialGradient>
                <linearGradient id="flightArc" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="50%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>

              <rect width="1000" height="500" fill="url(#oceanGlow)" />
              {[100, 200, 300, 400].map((y) => (
                <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#1e293b" strokeWidth={0.6 * pinScale} strokeDasharray="3 5" />
              ))}
              {[150, 300, 450, 600, 750, 900].map((x) => (
                <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2="500" stroke="#1e293b" strokeWidth={0.6 * pinScale} strokeDasharray="3 5" />
              ))}

              <g>
                {continentPaths.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="#1e3a5f"
                    fillOpacity="0.72"
                    stroke="#38bdf8"
                    strokeOpacity="0.28"
                    strokeWidth={0.9 * pinScale}
                  />
                ))}
              </g>

              <g opacity="0.22">
                {visibleDestinations.map((dest) => {
                  if (dest.code === effectiveOrigin) return null;
                  const [dx, dy] = projectGeo(dest.lat, dest.lon);
                  return (
                    <path
                      key={`net-${dest.code}`}
                      d={arcPath(origX, origY, dx, dy)}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth={0.9 * pinScale}
                      strokeDasharray="3 4"
                    />
                  );
                })}
              </g>

              {effectiveOrigin !== selected.code && (
                <g>
                  <path
                    d={arcPath(origX, origY, destX, destY)}
                    fill="none"
                    stroke="url(#flightArc)"
                    strokeWidth={2.6 * pinScale}
                    strokeLinecap="round"
                    className="animate-pulse"
                  />
                  <circle cx={origX} cy={origY} r={4.5 * pinScale} fill="#38bdf8" />
                </g>
              )}

              {visibleDestinations.map((dest) => {
                const [x, y] = projectGeo(dest.lat, dest.lon);
                const isSelected = dest.code === selected.code;
                const isOrigin = dest.code === effectiveOrigin;
                const isHovered = dest.code === hoveredCode;
                const showLabel = isSelected || isHovered || isOrigin || zoom >= 2.2;

                return (
                  <g
                    key={dest.code}
                    data-pin="true"
                    transform={`translate(${x}, ${y}) scale(${pinScale})`}
                    onClick={() => selectDestination(dest)}
                    onDoubleClick={() => selectDestination(dest, true)}
                    onMouseEnter={() => setHoveredCode(dest.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle r="15" fill="#f59e0b" fillOpacity="0.25" className="animate-ping" />
                    )}
                    <circle
                      r={isSelected ? 7.5 : isHovered ? 6.5 : 5}
                      fill={isSelected ? '#f59e0b' : isOrigin ? '#38bdf8' : '#ffffff'}
                      stroke={isSelected ? '#ffffff' : '#0ea5e9'}
                      strokeWidth="2"
                    />
                    {showLabel && (
                      <g transform="translate(0, -13)">
                        <rect
                          x="-40"
                          y="-16"
                          width="80"
                          height="17"
                          rx="6"
                          fill={isSelected ? '#f59e0b' : '#0f172a'}
                          fillOpacity="0.95"
                          stroke="#ffffff"
                          strokeOpacity="0.28"
                          strokeWidth="0.8"
                        />
                        <text
                          textAnchor="middle"
                          y="-4.5"
                          fill={isSelected ? '#0f172a' : '#f8fafc'}
                          fontSize="8.8"
                          fontWeight="700"
                        >
                          {dest.city} ({dest.code})
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Quick Country Pills below Map */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {visibleDestinations.map((dest) => {
              const isSelected = dest.code === selected.code;
              return (
                <button
                  key={dest.code}
                  type="button"
                  onClick={() => selectDestination(dest, zoom > 1.8)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <span>{dest.flag}</span>
                  <span>{dest.city}</span>
                  <span className="opacity-65">{dest.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Country Inspector Panel */}
        <div className="flex flex-col justify-between border-t border-slate-100 bg-white p-5 sm:p-6 lg:border-l lg:border-t-0">
          <div className="space-y-4">
            <div className={`rounded-2xl bg-gradient-to-br ${selected.gradient} p-5 text-white shadow-sm`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
                    {selected.flag} {selected.country} · {selected.region}
                  </p>
                  <h3 className="mt-1 text-2xl font-extrabold">{selected.city}</h3>
                  <p className="mt-0.5 text-xs text-white/90">{selected.tagline}</p>
                </div>
                <div className="rounded-xl bg-white/20 px-3 py-1.5 text-right backdrop-blur-xs">
                  <p className="text-xs font-extrabold tracking-wider">{selected.code}</p>
                  <p className="text-[10px] opacity-90">{hydrated ? localClock(selected.timeZone) : ''}</p>
                </div>
              </div>
            </div>

            <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
              {([
                { id: 'overview', label: '✨ Place & Tips' },
                { id: 'hotels', label: `🏨 Hotels (${hotels.length})` },
                { id: 'flights', label: `✈ Flights (${flights.length})` },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    activeTab === t.id ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="animate-fade-in space-y-4">
                <p className="text-sm leading-relaxed text-slate-600">{selected.description}</p>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-400">Best Season</p>
                    <p className="mt-0.5 font-bold text-slate-800">{selected.bestSeason}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-400">Currency</p>
                    <p className="mt-0.5 font-bold text-slate-800">{selected.currency}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">Must-See Highlights</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.highlights.map((h) => (
                      <span key={h} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                        {h}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">Local Flavors</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.cuisine.map((c) => (
                      <span key={c} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                        🍽 {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
                  <span className="font-bold">💡 Insider Tip:</span> {selected.travelTip}
                </div>

                {itineraries.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                      Community Itineraries
                    </p>
                    <div className="space-y-1.5">
                      {itineraries.map((it) => (
                        <Link
                          key={it._id}
                          href={`/itineraries/${it._id}`}
                          className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40"
                        >
                          <span className="truncate">{it.title}</span>
                          <span className="text-blue-600">{it.days?.length ?? 0}d →</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'hotels' && (
              <div className="animate-fade-in space-y-3">
                {hotelsLoading ? (
                  <p className="py-6 text-center text-xs text-slate-500">Loading stays in {selected.country}...</p>
                ) : hotels.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No hotels listed yet for {selected.country}.</p>
                ) : (
                  <div className="space-y-2.5">
                    {hotels.map((h) => (
                      <Link
                        key={h._id}
                        href={`/hotels/${h._id}`}
                        className="flex gap-3 rounded-2xl border border-slate-200 p-2.5 transition hover:border-blue-300 hover:shadow-xs"
                      >
                        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                          <img
                            src={h.photos?.[0] ? assetUrl(h.photos[0]) : FALLBACK_HOTEL_PHOTO}
                            alt={h.name}
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_HOTEL_PHOTO;
                            }}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900">{h.name}</p>
                          <p className="text-xs text-slate-500">
                            {cityName(h.city)} · {'★'.repeat(h.stars ?? 4)} · {h.averageRating?.toFixed(1) ?? '4.8'}
                          </p>
                          <p className="mt-1 text-xs font-bold text-blue-700">
                            {h.cheapestRoomPrice !== undefined
                              ? `From ${formatMoney(h.cheapestRoomPrice)} / night`
                              : 'Check availability'}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <Link
                  href={`/hotels?country=${selected.countryCode}&city=${selected.cityId}`}
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-center text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  View all hotels in {selected.country} →
                </Link>
              </div>
            )}

            {activeTab === 'flights' && (
              <div className="animate-fade-in space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                  <span className="font-semibold text-slate-600">
                    {effectiveOrigin} → {selected.code}
                  </span>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                  />
                </div>

                {flightsLoading ? (
                  <p className="py-6 text-center text-xs text-slate-500">Finding flights on {travelDate}...</p>
                ) : flights.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">Pick a future date to view flight timings.</p>
                ) : (
                  <div className="space-y-2">
                    {flights.map((f) => {
                      const cheapest = [...f.cabins].sort((a, b) => a.price - b.price)[0];
                      return (
                        <Link
                          key={f._id}
                          href={`/flights/${f._id}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-blue-300 hover:bg-blue-50/30"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900 tabular-nums">
                              {formatTime(f.departureAt)} → {formatTime(f.arrivalAt)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {f.flightNumber} · {formatDuration(f.departureAt, f.arrivalAt)} · Non-stop
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-extrabold text-blue-700 tabular-nums">
                              {PLATFORM_CURRENCY} {cheapest?.price.toLocaleString() ?? '—'}
                            </p>
                            <p className="text-[10px] font-semibold text-blue-600">Pick seats →</p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
            <Link
              href={`/flights?from=${effectiveOrigin}&to=${selected.code}&date=${travelDate}`}
              className="rounded-xl bg-blue-600 px-3 py-2.5 text-center text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              ✈ Flights to {selected.city}
            </Link>
            <Link
              href={`/hotels?country=${selected.countryCode}&city=${selected.cityId}`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-center text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-slate-50"
            >
              🏨 Hotels in {selected.city}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
