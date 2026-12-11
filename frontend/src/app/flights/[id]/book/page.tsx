'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/itinerary';
import {
  airlineOf,
  airportTimeZone,
  cabinRemaining,
  formatDateTime,
  formatDuration,
  passengerType,
  type Cabin,
  type Flight,
  type FlightSeatMapPreview,
  type Passenger,
  type PassengerType,
} from '@/lib/flights';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import { WholePlaneSeatMap } from '@/components/SeatMap';

type PassengerForm = {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBags: number;
};

type TypedPassenger = PassengerForm & { type: PassengerType };

const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';
const label = 'block text-xs font-semibold uppercase tracking-wide text-slate-500';

function blankPassenger(): PassengerForm {
  return { fullName: '', dateOfBirth: '', passportNumber: '', extraBags: 0 };
}

function typeBadge(type: PassengerType) {
  if (type === 'infant') return 'bg-purple-100 text-purple-700';
  if (type === 'child') return 'bg-amber-100 text-amber-700';
  return 'bg-blue-100 text-blue-700';
}

function BookingContent() {
  const params = useParams<{ id: string }>();
  const flightId = Array.isArray(params.id) ? params.id[0] : params.id;
  const searchParams = useSearchParams();
  const requestedCabin = searchParams.get('cabin');
  const requestedSeatsParam = searchParams.get('seats') ?? '';
  const requestedPaxCount = Math.max(1, Math.min(9, Number(searchParams.get('passengers') ?? '1') || 1));
  const returnFlightId = searchParams.get('returnFlightId') ?? '';
  const requestedReturnCabin = searchParams.get('returnCabin') ?? '';
  const router = useRouter();

  const [flight, setFlight] = useState<Flight | null>(null);
  const [returnFlight, setReturnFlight] = useState<Flight | null>(null);
  const [seatPreview, setSeatPreview] = useState<FlightSeatMapPreview | null>(null);
  const [returnSeatPreview, setReturnSeatPreview] = useState<FlightSeatMapPreview | null>(null);
  const [seatLeg, setSeatLeg] = useState<'outbound' | 'return'>('outbound');
  const [selectedReturnSeats, setSelectedReturnSeats] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);
  const [cabinCategory, setCabinCategory] = useState('');
  const [forms, setForms] = useState<PassengerForm[]>(() =>
    Array.from({ length: requestedPaxCount }, () => blankPassenger()),
  );
  const [selectedSeats, setSelectedSeats] = useState<string[]>(() =>
    requestedSeatsParam
      ? requestedSeatsParam.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
      : [],
  );
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!flightId) return;
    Promise.all([
      api<Flight>(`/flights/${flightId}`),
      api<FlightSeatMapPreview>(`/flights/${flightId}/seat-map`).catch(() => null),
      returnFlightId ? api<Flight>(`/flights/${returnFlightId}`).catch(() => null) : Promise.resolve(null),
      returnFlightId ? api<FlightSeatMapPreview>(`/flights/${returnFlightId}/seat-map`).catch(() => null) : Promise.resolve(null),
    ])
      .then(([data, mapData, returnData, returnMapData]) => {
        setFlight(data);
        setSeatPreview(mapData);
        setReturnFlight(returnData ?? null);
        setReturnSeatPreview(returnMapData);
        const preferred =
          data.cabins.find((item) => item.category === requestedCabin && cabinRemaining(item) > 0) ??
          data.cabins.find((item) => cabinRemaining(item) > 0) ??
          data.cabins[0];
        setCabinCategory(preferred?.category ?? '');
      })
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [flightId, requestedCabin, returnFlightId]);

  const cabin: Cabin | null = flight?.cabins.find((item) => item.category === cabinCategory) ?? null;
  const returnCabin: Cabin | null = returnFlight
    ? (returnFlight.cabins.find((item) => item.category === requestedReturnCabin) ??
       returnFlight.cabins.find((item) => item.category === cabinCategory) ??
       returnFlight.cabins[0] ?? null)
    : null;
  const roundTrip = Boolean(returnFlight);

  const typedPassengers: TypedPassenger[] = useMemo(
    () => forms.map((form) => ({ ...form, type: passengerType(form.dateOfBirth, flight?.departureAt) })),
    [forms, flight?.departureAt],
  );

  const seatedPassengers = typedPassengers.filter((passenger) => passenger.type !== 'infant');
  const seatCount = seatedPassengers.length;
  const adults = typedPassengers.filter((passenger) => passenger.type === 'adult').length;
  const infants = typedPassengers.filter((passenger) => passenger.type === 'infant').length;
  const extraBagPrice = (flight?.extraBagPrice ?? 0) + (returnFlight?.extraBagPrice ?? 0);
  const maxExtraBags = roundTrip
    ? Math.min(flight?.maxExtraBags ?? 0, returnFlight?.maxExtraBags ?? 0)
    : flight?.maxExtraBags ?? 0;

  const legFare = (cabin?.price ?? 0) + (returnCabin?.price ?? 0);
  const fareTotal = typedPassengers.reduce(
    (sum, passenger) => sum + legFare * (passenger.type === 'infant' ? 0.1 : 1),
    0,
  );
  const bagTotal = typedPassengers.reduce((sum, passenger) => sum + passenger.extraBags * extraBagPrice, 0);
  const total = Math.round((fareTotal + bagTotal) * 100) / 100;

  const updateForm = (index: number, patch: Partial<PassengerForm>) => {
    setForms((current) => current.map((form, i) => (i === index ? { ...form, ...patch } : form)));
  };

  const validatePassengers = (): string => {
    if (!flight || !cabin) return 'Choose a cabin before continuing.';
    if (forms.length === 0) return 'Add at least one passenger.';
    for (const passenger of typedPassengers) {
      if (!passenger.fullName.trim()) return 'Enter every passenger full name.';
      if (!passenger.dateOfBirth) return 'Enter every passenger date of birth.';
      if (!passenger.passportNumber.trim()) return 'Enter every passenger passport number.';
      if (flight.departureAt && new Date(passenger.dateOfBirth) >= new Date(flight.departureAt)) {
        return 'Every date of birth must be before departure.';
      }
    }
    if (seatCount < 1) return 'At least one passenger must be 2 or older to occupy a seat.';
    if (seatCount > 9) return 'A single booking can hold at most 9 seats.';
    if (seatCount > cabinRemaining(cabin)) return `Only ${cabinRemaining(cabin)} seat(s) are left in ${cabin.category}.`;
    if (returnCabin && seatCount > cabinRemaining(returnCabin)) {
      return `Only ${cabinRemaining(returnCabin)} seat(s) are left in ${returnCabin.category} on the return flight.`;
    }
    if (infants > adults) return 'Each infant must travel with an adult.';
    if (typedPassengers.some((passenger) => passenger.extraBags > maxExtraBags)) {
      return `This airline allows at most ${maxExtraBags} extra bag(s) per passenger.`;
    }
    return '';
  };

  const goToPassengers = () => {
    const problem = !cabin
      ? 'Choose a cabin before continuing.'
      : cabinRemaining(cabin) < 1
        ? 'This cabin is sold out.'
        : '';
    setError(problem);
    if (!problem) setStep(2);
  };

  const goToSeats = () => {
    const problem = validatePassengers();
    setError(problem);
    if (!problem) {
      // Trim or pre-validate seats against active cabin
      const activeSection = seatPreview?.cabins.find((c) => c.category === cabinCategory);
      if (activeSection) {
        const validAvail = new Set(activeSection.available);
        const filtered = selectedSeats.filter((s) => validAvail.has(s)).slice(0, seatCount);
        setSelectedSeats(filtered);
      } else {
        setSelectedSeats((prev) => prev.slice(0, seatCount));
      }
      setStep(3);
    }
  };

  const goToReview = () => {
    if (seatPreview && selectedSeats.length > 0 && selectedSeats.length !== seatCount) {
      setError(`Choose either all ${seatCount} outbound seat(s) on the plane or leave seats unselected to assign later.`);
      return;
    }
    if (roundTrip && returnSeatPreview && selectedReturnSeats.length > 0 && selectedReturnSeats.length !== seatCount) {
      setError(`Choose either all ${seatCount} return seat(s) or clear return seats to assign later.`);
      return;
    }
    setError('');
    setStep(4);
  };

  const handleSwitchCabinOnPlane = (nextCabin: string, initialSeat?: string) => {
    const targetCabin = flight?.cabins.find((c) => c.category === nextCabin);
    if (!targetCabin || cabinRemaining(targetCabin) < seatCount) {
      setError(`Not enough seats available in ${nextCabin} for ${seatCount} passenger(s).`);
      return;
    }
    setError('');
    setCabinCategory(nextCabin);
    setSelectedSeats(initialSeat ? [initialSeat] : []);
  };

  const submit = async () => {
    const problem = validatePassengers();
    if (problem) {
      setError(problem);
      return;
    }
    if (!accepted) {
      setError('Accept the airline policies before continuing.');
      return;
    }
    if (!flight || !cabin) return;
    setError('');
    setBusy(true);
    try {
      const booking = await api<{ _id: string }>('/flight-bookings/hold', {
        method: 'POST',
        body: JSON.stringify({
          flightId: flight._id,
          cabin: cabin.category,
          seats: seatCount,
          policiesAccepted: true,
          ...(roundTrip && returnFlight && returnCabin
            ? { returnFlightId: returnFlight._id, returnCabin: returnCabin.category }
            : {}),
        }),
      });
      const passengers: Passenger[] = typedPassengers.map((passenger) => ({
        fullName: passenger.fullName.trim(),
        dateOfBirth: passenger.dateOfBirth,
        passportNumber: passenger.passportNumber.trim(),
        extraBags: passenger.extraBags,
        extraBagWeightKg: passenger.extraBags > 0 ? cabin.bagWeightKg : 0,
      }));
      await api(`/flight-bookings/${booking._id}/passengers`, {
        method: 'PATCH',
        body: JSON.stringify({ passengers }),
      });

      if (selectedSeats.length === seatCount) {
        await api(`/flight-bookings/${booking._id}/seats`, {
          method: 'PATCH',
          body: JSON.stringify({ seats: selectedSeats, leg: 'outbound' }),
        });
      }
      if (roundTrip && returnFlight && selectedReturnSeats.length === seatCount) {
        await api(`/flight-bookings/${booking._id}/seats`, {
          method: 'PATCH',
          body: JSON.stringify({ seats: selectedReturnSeats, leg: 'return' }),
        });
      }

      router.push(`/payment/flight/${booking._id}`);
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading text="Loading booking options..." />;

  if (!flight) {
    return (
      <div className="animate-fade-in space-y-4">
        <ErrorBox message={error || 'Flight not found.'} />
        <Link href="/flights" className="text-sm font-semibold text-blue-600">← Back to flights</Link>
      </div>
    );
  }

  const airline = airlineOf(flight);

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={`/flights/${flight._id}`} className="text-sm font-semibold text-blue-600">← Back to flight</Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Book your flight</h1>
          <p className="text-sm text-slate-500">
            {airline.name} · {flight.flightNumber} · {flight.departureAirport} → {flight.arrivalAirport}
            {roundTrip && returnFlight ? ` · return ${returnFlight.flightNumber}` : ''}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-right shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estimated total</p>
          <p className="text-xl font-bold text-blue-700 tabular-nums">{formatMoney(total)}</p>
        </div>
      </div>

      <ol className="flex flex-wrap items-center gap-2 text-sm sm:gap-3">
        {['Cabin', 'Passengers', 'Plane Seats', 'Review & pay'].map((name, index) => {
          const value = index + 1;
          return (
            <li key={name} className="flex flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  if (value < step) {
                    setError('');
                    setStep(value);
                  }
                }}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition sm:text-sm ${
                  step === value
                    ? 'bg-blue-600 text-white shadow-xs'
                    : step > value
                      ? 'cursor-pointer bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {value}. {name}
              </button>
              {index < 3 && <span className="h-px flex-1 bg-slate-200" />}
            </li>
          );
        })}
      </ol>

      <ErrorBox message={error} />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {flight.departureAirport} → {flight.arrivalAirport}
            </p>
            <p className="text-xs text-slate-500">
              {formatDateTime(flight.departureAt, airportTimeZone(flight.departureAirport))} · {formatDuration(flight.departureAt, flight.arrivalAt)}
              {selectedSeats.length > 0 ? ` · Seats: ${selectedSeats.join(', ')}` : ''}
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{flight.status}</span>
        </div>
      </section>

      {step === 1 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">1. Choose your cabin</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {flight.cabins.map((item) => {
              const remaining = cabinRemaining(item);
              const selected = item.category === cabinCategory;
              return (
                <button
                  key={item._id ?? item.category}
                  type="button"
                  onClick={() => {
                    setCabinCategory(item.category);
                    if (item.category !== cabinCategory) setSelectedSeats([]);
                  }}
                  disabled={remaining < 1}
                  className={`rounded-2xl border p-5 text-left shadow-sm transition ${
                    selected ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/20' : 'border-slate-200 bg-white hover:border-blue-300'
                  } ${remaining < 1 ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold text-slate-900">{item.category}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.freeBags} free bag(s) · {item.bagWeightKg} kg each
                      </p>
                    </div>
                    <p className="text-lg font-bold text-blue-700 tabular-nums">{formatMoney(item.price)}</p>
                  </div>
                  <p className={`mt-3 text-xs font-semibold ${remaining < 1 ? 'text-red-600' : 'text-slate-600'}`}>
                    {remaining < 1 ? 'Sold out' : `${remaining} seat(s) remaining`}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={goToPassengers}
              disabled={!cabin || cabinRemaining(cabin) < 1}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue to passengers →
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">2. Passenger details</h2>
              <p className="text-sm text-slate-500">
                {seatCount} seat(s) · {infants} infant(s) on lap. Infants do not occupy a seat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setForms((current) => [...current, blankPassenger()])}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              + Add passenger
            </button>
          </div>

          <div className="space-y-4">
            {typedPassengers.map((passenger, index) => (
              <article key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Passenger {index + 1}</h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${typeBadge(passenger.type)}`}>
                      {passenger.type}
                    </span>
                  </div>
                  {forms.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setForms((current) => current.filter((_, i) => i !== index))}
                      className="text-xs font-semibold text-red-600 hover:text-red-800"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="sm:col-span-2">
                    <span className={label}>Full name</span>
                    <input
                      className={`mt-1 ${field}`}
                      value={passenger.fullName}
                      onChange={(e) => updateForm(index, { fullName: e.target.value })}
                      placeholder="As printed on the passport"
                    />
                  </label>
                  <label>
                    <span className={label}>Date of birth</span>
                    <input
                      className={`mt-1 ${field}`}
                      type="date"
                      max={new Date().toISOString().slice(0, 10)}
                      value={passenger.dateOfBirth}
                      onChange={(e) => updateForm(index, { dateOfBirth: e.target.value })}
                    />
                  </label>
                  <label>
                    <span className={label}>Passport number</span>
                    <input
                      className={`mt-1 ${field}`}
                      value={passenger.passportNumber}
                      onChange={(e) => updateForm(index, { passportNumber: e.target.value })}
                      placeholder="X1234567"
                    />
                  </label>
                  {maxExtraBags > 0 && (
                    <label>
                      <span className={label}>Extra bags</span>
                      <select
                        className={`mt-1 ${field}`}
                        value={passenger.extraBags}
                        onChange={(e) => updateForm(index, { extraBags: Number(e.target.value) })}
                      >
                        {Array.from({ length: maxExtraBags + 1 }, (_, bags) => (
                          <option key={bags} value={bags}>
                            {bags} {bags === 1 ? 'bag' : 'bags'}{bags > 0 && extraBagPrice > 0 ? ` (+${formatMoney(bags * extraBagPrice)})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap justify-between gap-3">
            <button
              type="button"
              onClick={() => { setError(''); setStep(1); }}
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={goToSeats}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              Choose seats on plane →
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">3. Choose your seats on the plane</h2>
              <p className="text-sm text-slate-500">
                Press {seatCount} seat(s) in <strong className="text-slate-700">{cabinCategory}</strong>, or click another cabin on the aircraft to switch.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setSelectedSeats([]); setStep(4); }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Skip & assign later
              </button>
            </div>
          </div>

          {roundTrip && returnFlight && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSeatLeg('outbound')}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  seatLeg === 'outbound' ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Outbound: {flight.flightNumber} ({flight.departureAirport} → {flight.arrivalAirport})
                {selectedSeats.length ? ` · ${selectedSeats.join(', ')}` : ''}
              </button>
              <button
                type="button"
                onClick={() => setSeatLeg('return')}
                className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  seatLeg === 'return' ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Return: {returnFlight.flightNumber} ({returnFlight.departureAirport} → {returnFlight.arrivalAirport})
                {selectedReturnSeats.length ? ` · ${selectedReturnSeats.join(', ')}` : ''}
              </button>
            </div>
          )}

          {seatLeg === 'outbound' || !roundTrip || !returnFlight ? (
            seatPreview && seatPreview.cabins.length > 0 ? (
              <WholePlaneSeatMap
                cabins={seatPreview.cabins}
                activeCabin={cabinCategory}
                selected={selectedSeats}
                max={seatCount}
                onChange={setSelectedSeats}
                onSwitchCabin={handleSwitchCabinOnPlane}
                flightNumber={flight.flightNumber}
                routeLabel={`${flight.departureAirport} → ${flight.arrivalAirport}`}
                passengerLabels={seatedPassengers.map((p, i) => p.fullName.trim() || `Passenger ${i + 1}`)}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Live cabin preview is unavailable for this flight right now; you can select seats right after holding.
              </div>
            )
          ) : returnSeatPreview && returnSeatPreview.cabins.length > 0 ? (
            <WholePlaneSeatMap
              cabins={returnSeatPreview.cabins}
              activeCabin={returnCabin?.category ?? cabinCategory}
              selected={selectedReturnSeats}
              max={seatCount}
              onChange={setSelectedReturnSeats}
              flightNumber={returnFlight.flightNumber}
              routeLabel={`${returnFlight.departureAirport} → ${returnFlight.arrivalAirport}`}
              passengerLabels={seatedPassengers.map((p, i) => p.fullName.trim() || `Passenger ${i + 1}`)}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Live cabin preview is unavailable for the return flight right now; you can assign return seats after holding.
            </div>
          )}

          <div className="flex flex-wrap justify-between gap-3">
            <button
              type="button"
              onClick={() => { setError(''); setStep(2); }}
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              ← Back to passengers
            </button>
            <button
              type="button"
              onClick={goToReview}
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              {selectedSeats.length === seatCount
                ? `Continue with seats ${selectedSeats.join(', ')} →`
                : 'Review booking →'}
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">4. Review and pay</h2>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Trip</h3>
              <p className="mt-2 text-base font-semibold text-slate-900">
                {flight.departureAirport} → {flight.arrivalAirport}
              </p>
              <p className="text-sm text-slate-600">{formatDateTime(flight.departureAt, airportTimeZone(flight.departureAirport))}</p>
              <p className="text-sm text-slate-600">
                {airline.name} · {flight.flightNumber} · {cabin?.category} · {seatCount} seat(s)
              </p>
              {roundTrip && returnFlight && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Return</p>
                  <p className="mt-1 text-base font-semibold text-slate-900">
                    {returnFlight.departureAirport} → {returnFlight.arrivalAirport}
                  </p>
                  <p className="text-sm text-slate-600">{formatDateTime(returnFlight.departureAt, airportTimeZone(returnFlight.departureAirport))}</p>
                  <p className="text-sm text-slate-600">
                    {airlineOf(returnFlight).name} · {returnFlight.flightNumber} · {returnCabin?.category} · {seatCount} seat(s)
                  </p>
                </div>
              )}
              {selectedSeats.length > 0 && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  💺 Outbound seats: {selectedSeats.join(', ')}
                </p>
              )}
              {roundTrip && selectedReturnSeats.length > 0 && (
                <p className="mt-2 ml-2 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                  💺 Return seats: {selectedReturnSeats.join(', ')}
                </p>
              )}

              <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">Passengers</h3>
              <ul className="mt-2 space-y-2">
                {typedPassengers.map((passenger, index) => (
                  <li key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <span className="font-medium text-slate-800">{passenger.fullName || `Passenger ${index + 1}`}</span>
                    <span className="text-xs text-slate-500">
                      {passenger.type}
                      {passenger.type !== 'infant' && selectedSeats[index] ? ` · Seat ${selectedSeats[index]}` : ''}
                      {passenger.extraBags > 0 ? ` · ${passenger.extraBags} extra bag(s)` : ''}
                    </span>
                  </li>
                ))}
              </ul>

              {flight.cancellationTiers && flight.cancellationTiers.length > 0 && (
                <>
                  <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-slate-500">Cancellation tiers</h3>
                  <ul className="mt-2 space-y-1 text-sm text-slate-600">
                    {[...flight.cancellationTiers]
                      .sort((a, b) => b.daysBefore - a.daysBefore)
                      .map((tier) => (
                        <li key={tier.daysBefore}>
                          {tier.daysBefore} day(s) or more before departure: {tier.refundPercent}% refund
                        </li>
                      ))}
                  </ul>
                </>
              )}
            </div>

            <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Price</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Fare</dt>
                  <dd className="font-medium text-slate-900">{formatMoney(fareTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Extra baggage</dt>
                  <dd className="font-medium text-slate-900">{formatMoney(bagTotal)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2 text-base">
                  <dt className="font-semibold text-slate-900">Total</dt>
                  <dd className="font-bold text-blue-700">{formatMoney(total)}</dd>
                </div>
              </dl>

              <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>I accept the airline baggage and cancellation policies.</span>
              </label>

              <p className="mt-3 text-xs text-slate-500">
                Your seats are held for 10 minutes while you complete payment.
              </p>

              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy || !accepted}
                className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Holding seats...' : 'Reserve seats & continue to payment'}
              </button>

              <button
                type="button"
                onClick={() => { setError(''); setStep(3); }}
                className="mt-2 w-full rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Back to seat map
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default function FlightBookingPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<Loading text="Loading booking..." />}>
        <BookingContent />
      </Suspense>
    </ProtectedRoute>
  );
}
