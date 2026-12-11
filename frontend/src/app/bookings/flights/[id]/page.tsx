'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { API_BASE, api, errorMessage } from '@/lib/api';
import { formatDate, formatMoney, toDateInput } from '@/lib/itinerary';
import {
  airlineOf,
  airportTimeZone,
  cabinRemaining,
  flightOf,
  formatDateTime,
  formatDuration,
  formatTime,
  statusBadgeClass,
  type ETicket,
  type Flight,
  type FlightBooking,
  type SeatMapData,
} from '@/lib/flights';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import ConfirmDialog from '@/components/ConfirmDialog';
import SeatMap from '@/components/SeatMap';

type RefundQuote = { reference?: string; total?: number; refundPercent?: number; refundAmount?: number };

type ChangeResult = {
  previousFlight: string;
  newFlight: string;
  cabin: string;
  previousTotal: number;
  newTotal: number;
  priceDifference: number;
};

type ChangeQuote = ChangeResult & { newFlightId: string; previousFlightId: string; previousCabin: string; seats: number };

type DestinationAirport = { cityId?: string; countryCode?: string; city?: string };

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';
const secondaryButton = 'rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

function BookingDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookingId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [booking, setBooking] = useState<FlightBooking | null>(null);
  const [destination, setDestination] = useState<DestinationAirport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [quote, setQuote] = useState<RefundQuote | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  const [ticket, setTicket] = useState<ETicket | null>(null);
  const [ticketError, setTicketError] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);

  const [seatMap, setSeatMap] = useState<SeatMapData | null>(null);
  const [seatLeg, setSeatLeg] = useState<'outbound' | 'return'>('outbound');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [seatBusy, setSeatBusy] = useState(false);

  const [changeOpen, setChangeOpen] = useState(false);
  const [changeDate, setChangeDate] = useState('');
  const [changeFlights, setChangeFlights] = useState<Flight[]>([]);
  const [changeFlightId, setChangeFlightId] = useState('');
  const [changeCabin, setChangeCabin] = useState('');
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeResult, setChangeResult] = useState<ChangeResult | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<FlightBooking>(`/flight-bookings/${bookingId}`);
      setBooking(res);
      const currentFlight = flightOf(res);
      if (currentFlight?.arrivalAirport) {
        try {
          const airport = await api<DestinationAirport>(`/airports/${encodeURIComponent(currentFlight.arrivalAirport)}`);
          setDestination(airport);
        } catch {
          setDestination(null);
        }
      } else setDestination(null);
      setError('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  const loadTicket = useCallback(async () => {
    setTicketLoading(true);
    try {
      const res = await api<ETicket>(`/flight-bookings/${bookingId}/e-ticket`);
      setTicket(res);
      setTicketError('');
    } catch (e: unknown) {
      setTicket(null);
      setTicketError(errorMessage(e));
    } finally {
      setTicketLoading(false);
    }
  }, [bookingId]);

  const loadSeats = useCallback(async (leg: 'outbound' | 'return' = seatLeg) => {
    try {
      const res = await api<SeatMapData>(`/flight-bookings/${bookingId}/seats?leg=${leg}`);
      setSeatMap(res);
      setSelectedSeats(res.selected ?? []);
    } catch (e: unknown) {
      setSeatMap(null);
      setError(errorMessage(e));
    }
  }, [bookingId, seatLeg]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    if (!booking) return;
    const ticketReady = ['Confirmed', 'Completed'].includes(booking.status);
    const activeHold = booking.status === 'Pending Payment'
      && !!booking.holdExpiresAt && new Date(booking.holdExpiresAt) > new Date();
    if (ticketReady) void Promise.resolve().then(loadTicket);
    if (booking.status === 'Confirmed' || activeHold) void Promise.resolve().then(() => loadSeats());
  }, [booking, loadSeats, loadTicket]);

  const flight = flightOf(booking);
  const returnFlight = booking?.returnFlightId && typeof booking.returnFlightId !== 'string'
    ? booking.returnFlightId
    : null;
  const airline = airlineOf(flight);
  const confirmed = booking?.status === 'Confirmed';
  const pending = booking?.status === 'Pending Payment';
  const holdActive = pending && !!booking?.holdExpiresAt && new Date(booking.holdExpiresAt) > new Date();
  const canManage = confirmed && !!flight && new Date(flight.departureAt) > new Date();

  const selectedNewFlight = changeFlights.find((item) => item._id === changeFlightId) ?? null;
  const effectiveChangeDate = changeDate || toDateInput(flight?.departureAt) || new Date().toISOString().slice(0, 10);

  const getQuote = async () => {
    try {
      setQuote(await api<RefundQuote>(`/flight-bookings/${bookingId}/refund-quote`));
      setError('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };

  const cancelBooking = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/flight-bookings/${bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      setSuccess('Your flight booking has been cancelled.');
      setConfirmCancel(false);
      setQuote(null);
      setTicket(null);
      setSeatMap(null);
      await load();
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const saveSeats = async () => {
    if (!seatMap) return;
    if (selectedSeats.length !== seatMap.seatCount) {
      setError(`Choose exactly ${seatMap.seatCount} seat(s) for this booking.`);
      return;
    }
    setSeatBusy(true);
    setError('');
    try {
      await api(`/flight-bookings/${bookingId}/seats`, {
        method: 'PATCH',
        body: JSON.stringify({ seats: selectedSeats, leg: seatLeg }),
      });
      setSuccess(`Seats ${selectedSeats.join(', ')} saved to your ${seatLeg} leg.`);
      await loadSeats(seatLeg);
      await load();
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setSeatBusy(false);
    }
  };

  const searchAlternatives = async () => {
    if (!flight) return;
    setChangeLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        departureAirport: flight.departureAirport,
        arrivalAirport: flight.arrivalAirport,
        date: effectiveChangeDate,
        passengers: String(booking?.seats ?? 1),
        sort: 'departure',
        page: '1',
        limit: '10',
      });
      const res = await api<{ items?: Flight[] }>(`/flights/search?${params}`);
      setChangeFlights((res.items ?? []).filter((item) => item._id !== flight._id));
      setChangeFlightId('');
      setChangeCabin('');
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setChangeLoading(false);
    }
  };

  const pickNewFlight = (item: Flight) => {
    setChangeFlightId(item._id);
    const preferred = item.cabins.find((cabin) => cabin.category === booking?.cabin);
    setChangeCabin(preferred?.category ?? item.cabins[0]?.category ?? '');
  };

  const submitChange = async () => {
    if (!changeFlightId || !changeCabin) {
      setError('Choose a new flight and cabin before confirming.');
      return;
    }
    setChangeBusy(true);
    setError('');
    try {
      const quoteQuery = new URLSearchParams({ flightId: changeFlightId, cabin: changeCabin });
      const quote = await api<ChangeQuote>(`/payments/flight-change-quote/${bookingId}?${quoteQuery}`);
      if (quote.priceDifference > 0) {
        const paymentQuery = new URLSearchParams({ flightId: changeFlightId, cabin: changeCabin });
        router.push(`/payment/flight-change/${bookingId}?${paymentQuery}`);
        return;
      }
      const res = await api<{ change: ChangeResult; message: string }>(`/flight-bookings/${bookingId}/change`, {
        method: 'POST',
        body: JSON.stringify({ newFlightId: changeFlightId, cabin: changeCabin, confirm: true }),
      });
      setChangeResult(res.change);
      setSuccess(res.message);
      setChangeOpen(false);
      setChangeFlights([]);
      setChangeFlightId('');
      setChangeCabin('');
      await load();
      await loadSeats();
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setChangeBusy(false);
    }
  };

  if (loading) return <Loading text="Loading your booking..." />;

  if (!booking) {
    return (
      <div className="animate-fade-in space-y-4">
        <ErrorBox message={error || 'Booking not found.'} />
        <Link href="/bookings/flights" className="text-sm font-semibold text-blue-600">← Back to flight bookings</Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/bookings/flights" className="text-sm font-semibold text-blue-600">← Back to flight bookings</Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Booking {booking.reference}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass(booking.status)}`}>
              {booking.status}
            </span>
            {booking.paymentStatus && (
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${statusBadgeClass(booking.paymentStatus)}`}>
                {booking.paymentStatus}
              </span>
            )}
          </div>
          {booking.createdAt && (
            <p className="mt-1 text-sm text-slate-500">Created {formatDate(booking.createdAt)}</p>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-right shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Booking total</p>
          <p className="text-xl font-bold text-blue-700">{formatMoney(booking.total ?? 0)}</p>
        </div>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={success} />

      {pending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div>
            <p className="text-sm font-semibold text-amber-900">Payment is still pending</p>
            <p className="text-xs text-amber-800">
              {holdActive
                ? `Your seats are held until ${formatDateTime(booking.holdExpiresAt)}.`
                : 'This hold has expired. Start a new booking to reserve seats again.'}
            </p>
          </div>
          {holdActive && (
            <Link
              href={`/payment/flight/${booking._id}${booking.paymentId ? `?retryPaymentId=${encodeURIComponent(booking.paymentId)}` : ''}`}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              {booking.paymentStatus === 'Failed' ? 'Retry payment' : booking.paymentStatus === 'Pending' ? 'Resume payment' : 'Pay now'}
            </Link>
          )}
        </div>
      )}

      {confirmed && flight && destination?.countryCode && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-5">
          <div>
            <h2 className="font-semibold text-slate-900">Make it a complete trip</h2>
            <p className="mt-1 text-sm text-slate-600">
              Find a place to stay near {destination.city || flight.arrivalAirport}.
            </p>
          </div>
          <Link
            href={`/hotels?country=${encodeURIComponent(destination.countryCode)}${destination.cityId ? `&city=${encodeURIComponent(destination.cityId)}` : ''}`}
            className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Browse hotels in {destination.city || flight.arrivalAirport} →
          </Link>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Flight</h2>
          {flight ? (
            <>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold text-slate-900">
                    {flight.departureAirport} → {flight.arrivalAirport}
                  </p>
                  <p className="text-sm text-slate-500">
                    {airline.name} · {flight.flightNumber}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{flight.status}</span>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-3 sm:items-center">
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatTime(flight.departureAt, airportTimeZone(flight.departureAirport))}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(flight.departureAt, airportTimeZone(flight.departureAirport))}</p>
                </div>
                <div className="text-center text-xs text-slate-500">
                  <p>{formatDuration(flight.departureAt, flight.arrivalAt)}</p>
                  <div className="my-2 h-px bg-slate-200" />
                  <p>Direct</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-2xl font-bold text-slate-900">{formatTime(flight.arrivalAt, airportTimeZone(flight.arrivalAirport))}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(flight.arrivalAt, airportTimeZone(flight.arrivalAirport))}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-slate-600">
                {booking.cabin} · {booking.seats} seat(s)
                {booking.seatNumbers && booking.seatNumbers.length > 0 ? ` · ${booking.seatNumbers.join(', ')}` : ' · seats not selected'}
              </p>
              {returnFlight && (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Return flight</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {returnFlight.flightNumber} · {returnFlight.departureAirport} → {returnFlight.arrivalAirport}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-center">
                    <div>
                      <p className="text-xl font-bold text-slate-900">{formatTime(returnFlight.departureAt, airportTimeZone(returnFlight.departureAirport))}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(returnFlight.departureAt, airportTimeZone(returnFlight.departureAirport))}</p>
                    </div>
                    <div className="text-center text-xs text-slate-500">
                      <p>{formatDuration(returnFlight.departureAt, returnFlight.arrivalAt)}</p>
                      <div className="my-2 h-px bg-slate-200" />
                      <p>Direct</p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-xl font-bold text-slate-900">{formatTime(returnFlight.arrivalAt, airportTimeZone(returnFlight.arrivalAirport))}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(returnFlight.arrivalAt, airportTimeZone(returnFlight.arrivalAirport))}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">
                    {booking.returnCabin} · {booking.seats} seat(s)
                    {booking.segments?.[1]?.seatNumbers?.length
                      ? ` · ${booking.segments[1].seatNumbers.join(', ')}`
                      : ' · seats not selected'}
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Flight details are no longer available.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Passengers</h2>
          {booking.passengers && booking.passengers.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {booking.passengers.map((passenger, index) => (
                <li key={index} className="rounded-xl bg-slate-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-800">{passenger.fullName}</p>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {passenger.type ?? 'adult'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Born {formatDate(passenger.dateOfBirth)} · Passport {passenger.passportNumber}
                    {passenger.extraBags ? ` · ${passenger.extraBags} extra bag(s)` : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Passenger details were not saved for this booking.</p>
          )}
        </div>
      </section>

      {['Confirmed', 'Completed'].includes(booking.status) && (
        <section id="ticket" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">E-ticket</h2>
              <p className="text-sm text-slate-500">Your ticket is issued after payment confirmation.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void loadTicket()} disabled={ticketLoading} className={secondaryButton}>
                {ticketLoading ? 'Loading...' : ticket ? 'Refresh ticket' : 'Load e-ticket'}
              </button>
              {ticket && (
                <a
                  href={`${API_BASE}/flight-bookings/${bookingId}/e-ticket.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className={secondaryButton}
                >
                  Download PDF
                </a>
              )}
            </div>
          </div>

          {ticketError && <div className="mt-3"><ErrorBox message={ticketError} /></div>}

          {ticket && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 px-5 py-4 text-white">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">E-ticket</p>
                  <p className="text-lg font-bold">{ticket.ticketNumber}</p>
                </div>
                <div className="text-right text-xs text-slate-300">
                  <p>Issued {formatDateTime(ticket.issuedAt)}</p>
                  <p>{ticket.status}</p>
                </div>
              </div>
              <div className="grid gap-4 bg-white p-5 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Outbound flight</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {ticket.flight ? `${ticket.flight.departureAirport} → ${ticket.flight.arrivalAirport}` : '—'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {ticket.flight ? `${ticket.flight.flightNumber} · ${formatDateTime(ticket.flight.departureAt, airportTimeZone(ticket.flight.departureAirport))}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cabin & seats</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{ticket.cabin}</p>
                  <p className="text-xs text-slate-500">{ticket.seats.length ? ticket.seats.join(', ') : 'Seats not selected'}</p>
                </div>
                {ticket.returnFlight && (
                  <>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Return flight</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {ticket.returnFlight.departureAirport} → {ticket.returnFlight.arrivalAirport}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ticket.returnFlight.flightNumber} · {formatDateTime(ticket.returnFlight.departureAt, airportTimeZone(ticket.returnFlight.departureAirport))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Return cabin & seats</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{ticket.returnCabin ?? ticket.cabin}</p>
                      <p className="text-xs text-slate-500">
                        {ticket.returnSeats && ticket.returnSeats.length ? ticket.returnSeats.join(', ') : 'Seats not selected'}
                      </p>
                    </div>
                  </>
                )}
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Passengers</p>
                  <p className="mt-1 text-sm text-slate-800">
                    {ticket.passengers.length
                      ? ticket.passengers.map((passenger) => passenger.fullName).join(', ')
                      : `${ticket.passengerCount} passenger(s)`}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reference</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{ticket.reference}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total paid</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatMoney(ticket.total ?? 0)}</p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {seatMap && (
        <section id="seats" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Choose your seats</h2>
              <p className="text-sm text-slate-500">
                Pick exactly {seatMap.seatCount} seat(s) in {seatMap.cabin}{returnFlight ? ` (${seatLeg} leg)` : ''}.
              </p>
              {returnFlight && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSeatLeg('outbound');
                      void loadSeats('outbound');
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                      seatLeg === 'outbound' ? 'bg-blue-600 text-white' : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Outbound ({flight?.departureAirport} → {flight?.arrivalAirport})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSeatLeg('return');
                      void loadSeats('return');
                    }}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                      seatLeg === 'return' ? 'bg-blue-600 text-white' : 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Return ({returnFlight.departureAirport} → {returnFlight.arrivalAirport})
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => void saveSeats()}
              disabled={seatBusy || selectedSeats.length !== seatMap.seatCount}
              className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {seatBusy ? 'Saving...' : 'Save seats'}
            </button>
          </div>
          <div className="mt-4">
            <SeatMap
              available={seatMap.available}
              taken={seatMap.taken}
              selected={selectedSeats}
              max={seatMap.seatCount}
              onChange={setSelectedSeats}
              cabinName={seatMap.cabin}
              passengerLabels={(booking.passengers ?? [])
                .filter((p) => p.type !== 'infant')
                .map((p) => p.fullName)}
            />
          </div>
        </section>
      )}

      {canManage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Change flight</h2>
              <p className="text-sm text-slate-500">Move this booking to another flight on the same route.</p>
            </div>
            <button type="button" onClick={() => setChangeOpen((open) => !open)} className={secondaryButton}>
              {changeOpen ? 'Close' : 'Find another flight'}
            </button>
          </div>

          {changeResult && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <p className="font-semibold">
                Changed {changeResult.previousFlight} → {changeResult.newFlight} ({changeResult.cabin})
              </p>
              <p className="mt-1">
                Previous total {formatMoney(changeResult.previousTotal)} · New total {formatMoney(changeResult.newTotal)} ·
                {' '}Difference {formatMoney(changeResult.priceDifference)}
              </p>
            </div>
          )}

          {changeOpen && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-medium">
                  Travel date
                  <input
                    type="date"
                    className={`mt-1 ${field}`}
                    min={new Date().toISOString().slice(0, 10)}
                    value={effectiveChangeDate}
                    onChange={(e) => setChangeDate(e.target.value)}
                  />
                </label>
                <button type="button" onClick={() => void searchAlternatives()} disabled={changeLoading} className={secondaryButton}>
                  {changeLoading ? 'Searching...' : 'Search same route'}
                </button>
              </div>

              {changeFlights.length > 0 && (
                <div className="space-y-2">
                  {changeFlights.map((item) => {
                    const cheapest = [...item.cabins].sort((a, b) => a.price - b.price)[0];
                    const selected = item._id === changeFlightId;
                    return (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => pickNewFlight(item)}
                        className={`w-full rounded-xl border p-4 text-left transition ${
                          selected ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20' : 'border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {item.flightNumber} · {formatTime(item.departureAt)} → {formatTime(item.arrivalAt)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatDateTime(item.departureAt)} · {formatDuration(item.departureAt, item.arrivalAt)}
                            </p>
                          </div>
                          <div className="text-right text-xs text-slate-500">
                            <p className="font-semibold text-blue-700">
                              {cheapest ? formatMoney(cheapest.price) : '—'}
                            </p>
                            <p>{item.cabins.map((cabin) => `${cabin.category}: ${cabinRemaining(cabin)} left`).join(' · ')}</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedNewFlight && (
                <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-4">
                  <label className="text-sm font-medium">
                    Cabin on the new flight
                    <select
                      className={`mt-1 ${field}`}
                      value={changeCabin}
                      onChange={(e) => setChangeCabin(e.target.value)}
                    >
                      {selectedNewFlight.cabins.map((cabin) => (
                        <option key={cabin._id ?? cabin.category} value={cabin.category}>
                          {cabin.category} · {formatMoney(cabin.price)} · {cabinRemaining(cabin)} left
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void submitChange()}
                    disabled={changeBusy || !changeCabin}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {changeBusy ? 'Calculating fare...' : 'Review fare & continue →'}
                  </button>
                </div>
              )}

              {!changeLoading && changeFlights.length === 0 && (
                <p className="text-sm text-slate-500">Search a date to see other flights on this route.</p>
              )}
            </div>
          )}
        </section>
      )}

      {canManage && (
        <section className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Cancel booking</h2>
          <p className="text-sm text-slate-500">Refunds follow the airline cancellation tiers for this flight.</p>

          {quote && (
            <div className="mt-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
              <p className="font-semibold">
                Refund quote: {formatMoney(quote.refundAmount ?? 0)} ({quote.refundPercent ?? 0}% of {formatMoney(quote.total ?? booking.total ?? 0)})
              </p>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void getQuote()} className={secondaryButton}>
              Check refund quote
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
            >
              Cancel booking
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this flight booking?"
        message="We will release your seats and apply the airline cancellation policy. This cannot be undone."
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => void cancelBooking()}
        busy={busy}
        confirmLabel="Cancel booking"
      />
    </div>
  );
}

export default function FlightBookingDetailPage() {
  return (
    <ProtectedRoute>
      <BookingDetailContent />
    </ProtectedRoute>
  );
}
