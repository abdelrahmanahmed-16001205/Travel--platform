'use client';
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useState } from 'react';
import { api, assetUrl } from '@/lib/api';
import { DESTINATIONS } from '@/lib/destinations';
import {
  cityName,
  formatDate,
  type FlightBookingOption,
  type HotelBookingOption,
  type ItineraryBookingLink,
  type ItineraryDay,
  type ItineraryFlightsResponse,
  type ItineraryHotelsResponse,
} from '@/lib/itinerary';
import type { AskConfirm, RunAction } from './types';

type Props = {
  itineraryId: string;
  startDate?: string;
  days?: ItineraryDay[];
  hotels: ItineraryHotelsResponse | null;
  flights: ItineraryFlightsResponse | null;
  hotelBookings: HotelBookingOption[];
  flightBookings: FlightBookingOption[];
  busy: boolean;
  run: RunAction;
  askConfirm: AskConfirm;
};

function addIsoDays(base: string, offset: number): string {
  const date = new Date(`${base.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function cityStays(startDate?: string, days: ItineraryDay[] = []) {
  if (!startDate || days.length === 0) return [];
  const groups: { city: string; checkIn: string; checkOut: string; firstDay: number; lastDay: number }[] = [];
  for (const day of days) {
    const checkIn = day.date ? day.date.slice(0, 10) : addIsoDays(startDate, day.number - 1);
    const checkOut = addIsoDays(checkIn, 1);
    const last = groups[groups.length - 1];
    if (last && last.city.toLowerCase() === day.city.toLowerCase()) {
      last.lastDay = day.number;
      last.checkOut = checkOut;
    } else {
      groups.push({ city: day.city, checkIn, checkOut, firstDay: day.number, lastDay: day.number });
    }
  }
  return groups;
}

function airportForCity(city?: string, fallbackAirports: string[] = []): string {
  if (city) {
    const normalized = city.trim().toLowerCase();
    const match = DESTINATIONS.find(
      (d) => d.cityId.toLowerCase() === normalized || d.city.toLowerCase() === normalized,
    );
    if (match) return match.code;
  }
  return fallbackAirports[0] ?? '';
}

function hotelOptionLabel(booking: HotelBookingOption): string {
  const hotel = typeof booking.hotelId === 'string' ? null : booking.hotelId;
  const name = hotel?.name ?? 'Hotel booking';
  const city = hotel?.city ? ` - ${hotel.city}` : '';
  const dates = booking.checkIn && booking.checkOut
    ? ` (${formatDate(booking.checkIn)} to ${formatDate(booking.checkOut)})`
    : '';
  return `${name}${city}${dates} - ${booking.reference ?? booking._id}`;
}

function flightOptionLabel(booking: FlightBookingOption): string {
  const flight = typeof booking.flightId === 'string' ? null : booking.flightId;
  const route = flight?.departureAirport && flight?.arrivalAirport
    ? `${flight.departureAirport} to ${flight.arrivalAirport}`
    : 'Flight booking';
  const number = flight?.flightNumber ? `${flight.flightNumber} ` : '';
  const date = flight?.departureAt ? ` - ${formatDate(flight.departureAt)}` : '';
  return `${number}${route}${date} - ${booking.reference ?? booking._id}`;
}

function LinkedList({
  links,
  type,
  busy,
  onDetach,
}: {
  links: ItineraryBookingLink[];
  type: 'hotel' | 'flight';
  busy: boolean;
  onDetach: (link: ItineraryBookingLink) => void;
}) {
  const filtered = links.filter((link) => link.type === type);
  if (filtered.length === 0) {
    return <p className="text-sm text-slate-500">No {type === 'hotel' ? 'hotel stays' : 'flights'} attached yet.</p>;
  }
  return (
    <ul className="space-y-2">
      {filtered.map((link) => (
        <li
          key={`${link.type}-${link.bookingId}`}
          className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2"
        >
          <div>
            <p className="text-sm font-medium text-slate-800">{link.summary || link.reference}</p>
            <p className="text-xs text-slate-500">Reference {link.reference}</p>
          </div>
          <button
            type="button"
            onClick={() => onDetach(link)}
            disabled={busy}
            className="text-xs font-semibold text-red-600 transition hover:text-red-800 disabled:opacity-50"
          >
            Detach
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function BookingsPanel({
  itineraryId,
  startDate,
  days = [],
  hotels,
  flights,
  hotelBookings,
  flightBookings,
  busy,
  run,
  askConfirm,
}: Props) {
  const [hotelBookingId, setHotelBookingId] = useState('');
  const [flightBookingId, setFlightBookingId] = useState('');
  const [stayGuests, setStayGuests] = useState(2);
  const [stayRooms, setStayRooms] = useState(1);

  const stays = cityStays(startDate, days);
  const firstDayAirport = airportForCity(days[0]?.city, flights?.destinationAirports);
  const [flightOrigin, setFlightOrigin] = useState(() => (firstDayAirport === 'CAI' ? 'LHR' : 'CAI'));
  const [flightTripType, setFlightTripType] = useState<'one-way' | 'round-trip'>('round-trip');
  const firstDate = startDate ? startDate.slice(0, 10) : '';
  const lastDate = firstDate && days.length > 0 ? addIsoDays(firstDate, days.length - 1) : '';

  const linked = [...(hotels?.linked ?? []), ...(flights?.linked ?? [])];
  const attachedIds = new Set(linked.map((link) => String(link.bookingId)));

  const availableHotels = hotelBookings.filter(
    (booking) => booking.status === 'Confirmed' && !attachedIds.has(booking._id),
  );
  const availableFlights = flightBookings.filter(
    (booking) => booking.status === 'Confirmed' && !attachedIds.has(booking._id),
  );

  const detach = (link: ItineraryBookingLink) => {
    askConfirm({
      title: 'Detach booking?',
      message: 'The booking will be removed from this itinerary. The booking itself is not cancelled.',
      success: 'Booking detached.',
      action: () =>
        api(`/itineraries/${itineraryId}/bookings/${link.bookingId}`, {
          method: 'DELETE',
          body: JSON.stringify({ confirm: true }),
        }),
    });
  };

  const attachHotel = async () => {
    if (!hotelBookingId) return;
    const saved = await run(
      () =>
        api(`/itineraries/${itineraryId}/bookings`, {
          method: 'POST',
          body: JSON.stringify({ type: 'hotel', bookingId: hotelBookingId }),
        }),
      'Hotel booking attached.',
    );
    if (saved) setHotelBookingId('');
  };

  const attachFlight = async () => {
    if (!flightBookingId) return;
    const saved = await run(
      () =>
        api(`/itineraries/${itineraryId}/bookings`, {
          method: 'POST',
          body: JSON.stringify({ type: 'flight', bookingId: flightBookingId }),
        }),
      'Flight booking attached.',
    );
    if (saved) setFlightBookingId('');
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">Hotels & flights</h2>
      <p className="text-sm text-slate-500">Attach confirmed bookings and explore stays and flights in your destinations.</p>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Attached hotels</h3>
          <LinkedList links={linked} type="hotel" busy={busy} onDetach={detach} />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={hotelBookingId}
              onChange={(event) => setHotelBookingId(event.target.value)}
              disabled={busy || availableHotels.length === 0}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
            >
              <option value="">
                {availableHotels.length ? 'Choose a confirmed hotel booking' : 'No confirmed hotel bookings available'}
              </option>
              {availableHotels.map((booking) => (
                <option key={booking._id} value={booking._id}>
                  {hotelOptionLabel(booking)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void attachHotel()}
              disabled={busy || !hotelBookingId}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              Attach hotel
            </button>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Attached flights</h3>
          <LinkedList links={linked} type="flight" busy={busy} onDetach={detach} />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={flightBookingId}
              onChange={(event) => setFlightBookingId(event.target.value)}
              disabled={busy || availableFlights.length === 0}
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100"
            >
              <option value="">
                {availableFlights.length ? 'Choose a confirmed flight booking' : 'No confirmed flight bookings available'}
              </option>
              {availableFlights.map((booking) => (
                <option key={booking._id} value={booking._id}>
                  {flightOptionLabel(booking)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void attachFlight()}
              disabled={busy || !flightBookingId}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              Attach flight
            </button>
          </div>
        </div>
      </div>

      {(stays.length > 0 || (firstDayAirport && firstDate)) && (
        <div className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Quick search from itinerary schedule</h3>
              <p className="text-xs text-slate-500">Prefill hotel dates per city stay or search flights arriving on Day 1.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 font-medium text-slate-700">
                Guests
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={stayGuests}
                  onChange={(e) => setStayGuests(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
              <label className="flex items-center gap-1.5 font-medium text-slate-700">
                Rooms
                <input
                  type="number"
                  min="1"
                  max="8"
                  value={stayRooms}
                  onChange={(e) => setStayRooms(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </label>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {firstDayAirport && firstDate && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={flightOrigin}
                  onChange={(e) => setFlightOrigin(e.target.value)}
                  aria-label="Origin airport"
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                >
                  {DESTINATIONS.filter((d) => d.code !== firstDayAirport).map((d) => (
                    <option key={d.code} value={d.code}>
                      From {d.city} ({d.code})
                    </option>
                  ))}
                </select>
                <select
                  value={flightTripType}
                  onChange={(e) => setFlightTripType(e.target.value as 'one-way' | 'round-trip')}
                  aria-label="Flight trip type"
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="round-trip">Round-trip</option>
                  <option value="one-way">One-way</option>
                </select>
                <Link
                  href={`/flights?${new URLSearchParams({
                    from: flightOrigin,
                    to: firstDayAirport,
                    date: firstDate,
                    tripType: flightTripType,
                    ...(flightTripType === 'round-trip' && lastDate ? { returnDate: lastDate } : {}),
                  }).toString()}`}
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                >
                  ✈ Flights {flightOrigin} → {firstDayAirport} ({firstDate}{flightTripType === 'round-trip' && lastDate ? ` ↔ ${lastDate}` : ''})
                </Link>
              </div>
            )}
            {stays.map((stay) => (
              <Link
                key={`${stay.city}-${stay.firstDay}`}
                href={`/hotels?${new URLSearchParams({
                  city: stay.city,
                  checkIn: stay.checkIn,
                  checkOut: stay.checkOut,
                  guests: String(stayGuests),
                  rooms: String(stayRooms),
                }).toString()}`}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
              >
                🏨 Hotels in {cityName(stay.city)} (Day {stay.firstDay}{stay.lastDay > stay.firstDay ? `–${stay.lastDay}` : ''} · {stay.checkIn} → {stay.checkOut})
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Hotel suggestions</h3>
          {(hotels?.suggestions ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No hotel suggestions for these destinations yet.</p>
          ) : (
            <ul className="space-y-2">
              {(hotels?.suggestions ?? []).map((hotel) => (
                <li key={hotel._id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
                  {hotel.photos?.[0] ? (
                    <img
                      src={assetUrl(hotel.photos[0])}
                      alt={hotel.name}
                      className="h-14 w-16 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
                      Hotel
                    </div>
                  )}
                  <div className="min-w-0">
                    <Link
                      href={(() => {
                        const stay = stays.find((s) => s.city.toLowerCase() === (hotel.city ?? '').toLowerCase());
                        if (!stay) return `/hotels/${hotel._id}`;
                        return `/hotels/${hotel._id}?${new URLSearchParams({ checkIn: stay.checkIn, checkOut: stay.checkOut, guests: String(stayGuests) }).toString()}`;
                      })()}
                      className="truncate text-sm font-semibold text-slate-900 hover:text-blue-700"
                    >
                      {hotel.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {hotel.city ?? ''} {hotel.country ? `, ${hotel.country}` : ''}
                    </p>
                    <p className="text-xs text-amber-600">
                      {hotel.stars ?? 0} star{(hotel.stars ?? 0) === 1 ? '' : 's'}
                      {hotel.averageRating ? ` - ${hotel.averageRating.toFixed(1)} guest rating` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Flight suggestions</h3>
          {(flights?.suggestions ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No scheduled flights between these destinations yet.</p>
          ) : (
            <ul className="space-y-2">
              {(flights?.suggestions ?? []).map((flight) => {
                const airline = typeof flight.airlineId === 'string' ? flight.airlineId : flight.airlineId?.name;
                return (
                  <li key={flight._id} className="rounded-xl border border-slate-200 px-3 py-2 transition hover:border-blue-300">
                    <Link href={`/flights/${flight._id}`} className="block">
                      <p className="text-sm font-semibold text-slate-900 hover:text-blue-700">
                        {flight.flightNumber ?? 'Flight'} {flight.departureAirport} to {flight.arrivalAirport}
                      </p>
                      <p className="text-xs text-slate-500">
                        {airline ? `${airline} - ` : ''}
                        {formatDate(flight.departureAt)}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
