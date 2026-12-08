'use client';
import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import Loading from '@/components/Loading';
import ErrorBox from '@/components/ErrorBox';
import SuccessBox from '@/components/SuccessBox';
import EmptyState from '@/components/EmptyState';
import ConfirmDialog from '@/components/ConfirmDialog';
import ImageUpload from '@/components/ImageUpload';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type Room = {
  _id: string;
  roomName: string;
  type: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  active: boolean;
  availableRanges?: Range[];
  blockedRanges?: Range[];
};
type Range = { start: string; end: string };
type Hotel = {
  _id: string;
  name: string;
  address: string;
  city: string;
  country: string;
  description?: string;
  photos?: string[];
  amenities?: string[];
  stars?: number;
  checkInTime?: string;
  checkOutTime?: string;
  policyNotes?: string;
  acceptedPayments?: string[];
  cancellationTiers?: { daysBefore: number; refundPercent: number }[];
  rooms?: Room[];
};
type Availability = {
  rooms: {
    roomId: string;
    roomName: string;
    active: boolean;
    availableRanges: Range[];
    blockedRanges: Range[];
    reservations: { reference?: string; checkIn: string; checkOut: string; status: string }[];
  }[];
};
const input =
  'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20';
const blankRoom = { roomName: '', type: 'Standard', beds: 1, maxOccupancy: 2, pricePerNight: 0 };

function ModeratorContent() {
  const { user } = useAuth();
  const [hotelId, setHotelId] = useState(user?.assignedProviderId ?? '');
  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [reservations, setReservations] = useState<{ items: Record<string, unknown>[]; page: number; total: number }>({
    items: [],
    page: 1,
    total: 0,
  });
  const [hotelForm, setHotelForm] = useState({
    name: '',
    address: '',
    city: '',
    country: '',
    description: '',
    photos: [] as string[],
    amenities: '',
    stars: 3,
  });
  const [roomForm, setRoomForm] = useState(blankRoom);
  const [editingRoom, setEditingRoom] = useState('');
  const [rangeForm, setRangeForm] = useState({ roomId: '', start: '', end: '', originalStart: '', originalEnd: '' });
  const [policies, setPolicies] = useState({
    checkInTime: '14:00',
    checkOutTime: '11:00',
    policyNotes: '',
    acceptedPayments: 'Visa, Mastercard',
    cancellationTiers: '7:100,1:50,0:0',
  });
  const [tab, setTab] = useState('info');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => Promise<void> } | null>(null);
  const loadHotel = async (id = hotelId) => {
    if (!id) {
      setError('Enter your assigned hotel ID.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const h = await api<Hotel>(`/hotels/${id}`);
      setHotel(h);
      setHotelId(id);
      setHotelForm({
        name: h.name ?? '',
        address: h.address ?? '',
        city: h.city ?? '',
        country: h.country ?? '',
        description: h.description ?? '',
        photos: h.photos ?? [],
        amenities: (h.amenities ?? []).join(', '),
        stars: h.stars ?? 3,
      });
      setPolicies({
        checkInTime: h.checkInTime ?? '14:00',
        checkOutTime: h.checkOutTime ?? '11:00',
        policyNotes: h.policyNotes ?? '',
        acceptedPayments: (h.acceptedPayments ?? []).join(', '),
        cancellationTiers:
          (h.cancellationTiers ?? []).map((t) => `${t.daysBefore}:${t.refundPercent}`).join(',') || '7:100,1:50,0:0',
      });
    } catch (e: unknown) {
      setError(errorMessage(e));
      setHotel(null);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (user?.assignedProviderId) void Promise.resolve().then(() => loadHotel(user.assignedProviderId)); // load the assigned provider once auth is ready
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.assignedProviderId]);
  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await work();
      setSuccess(message);
      await loadHotel();
    } catch (e: unknown) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const saveHotel = () =>
    run(
      () =>
        api(`/hotels/${hotelId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...hotelForm,
            photos: hotelForm.photos,
            amenities: hotelForm.amenities
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          }),
        }),
      'Hotel information updated.',
    );
  const saveRoom = () =>
    run(
      () =>
        api(`/hotels/${hotelId}/rooms${editingRoom ? `/${editingRoom}` : ''}`, {
          method: editingRoom ? 'PATCH' : 'POST',
          body: JSON.stringify(roomForm),
        }),
      editingRoom ? 'Room updated.' : 'Room added.',
    ).then(() => {
      setEditingRoom('');
      setRoomForm(blankRoom);
    });
  const refreshAvailability = async () => {
    try {
      setAvailability(await api<Availability>(`/hotels/${hotelId}/availability`));
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };
  const refreshReservations = async () => {
    try {
      setReservations(
        await api<{ items: Record<string, unknown>[]; page: number; total: number }>(
          `/hotels/${hotelId}/reservations?page=1`,
        ),
      );
    } catch (e: unknown) {
      setError(errorMessage(e));
    }
  };
  const savePolicies = () =>
    run(
      () =>
        api(`/hotels/${hotelId}/policies`, {
          method: 'PUT',
          body: JSON.stringify({
            checkInTime: policies.checkInTime,
            checkOutTime: policies.checkOutTime,
            policyNotes: policies.policyNotes,
            acceptedPayments: policies.acceptedPayments
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
            cancellationTiers: policies.cancellationTiers.split(',').map((pair) => {
              const [daysBefore, refundPercent] = pair.split(':').map(Number);
              return { daysBefore, refundPercent };
            }),
          }),
        }),
      'Hotel policies saved.',
    );
  const tabs = [
    { id: 'info', label: 'Hotel info' },
    { id: 'rooms', label: 'Rooms' },
    { id: 'availability', label: 'Availability' },
    { id: 'policies', label: 'Policies' },
    { id: 'reservations', label: 'Reservations' },
  ];
  return (
    <div className="mx-auto max-w-6xl animate-fade-in space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Management</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Hotel Moderator Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage hotel details, rooms, availability, policies and reservations.
        </p>
      </header>
      {!user?.assignedProviderId && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <label className="text-sm font-medium">
            Hotel ID
            <input
              className={`${input} mt-1`}
              value={hotelId}
              onChange={(e) => setHotelId(e.target.value)}
              placeholder="Enter the hotel ID assigned to you"
            />
          </label>
          <button
            onClick={() => void loadHotel()}
            className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Load hotel
          </button>
        </div>
      )}
      <ErrorBox message={error} />
      <SuccessBox message={success} />
      {loading ? (
        <Loading text="Loading hotel dashboard..." />
      ) : hotel ? (
        <>
          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  if (t.id === 'availability') void refreshAvailability();
                  if (t.id === 'reservations') void refreshReservations();
                }}
                className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === t.id ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'info' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold">Hotel information & photos</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {(['name', 'address', 'city', 'country'] as const).map((k) => (
                  <label key={k} className="text-sm font-medium capitalize">
                    {k === 'city' ? 'City ID (e.g. cairo)' : k === 'country' ? 'Country code (e.g. EG)' : k}
                    <input
                      className={`${input} mt-1`}
                      value={hotelForm[k]}
                      onChange={(e) => setHotelForm((f) => ({ ...f, [k]: e.target.value }))}
                    />
                  </label>
                ))}
                <label className="text-sm font-medium">
                  Stars
                  <select
                    className={`${input} mt-1`}
                    value={hotelForm.stars}
                    onChange={(e) => setHotelForm((f) => ({ ...f, stars: Number(e.target.value) }))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Description
                  <textarea
                    className={`${input} mt-1`}
                    rows={4}
                    value={hotelForm.description}
                    onChange={(e) => setHotelForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </label>
                <div className="sm:col-span-2">
                  <ImageUpload
                    label="Hotel photos"
                    value={hotelForm.photos}
                    onChange={(photos) => setHotelForm((f) => ({ ...f, photos }))}
                    max={5}
                    hint="Upload up to five hotel photos or add image URLs."
                  />
                </div>
                <label className="text-sm font-medium sm:col-span-2">
                  Amenities (comma separated)
                  <input
                    className={`${input} mt-1`}
                    value={hotelForm.amenities}
                    onChange={(e) => setHotelForm((f) => ({ ...f, amenities: e.target.value }))}
                  />
                </label>
              </div>
              <button
                disabled={busy}
                onClick={() => void saveHotel()}
                className="mt-4 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Save hotel details
              </button>
            </section>
          )}
          {tab === 'rooms' && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-semibold">{editingRoom ? 'Edit room' : 'Add a room'}</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(['roomName', 'type'] as const).map((k) => (
                    <label key={k} className="text-sm font-medium">
                      {k === 'roomName' ? 'Room name' : 'Room type'}
                      <input
                        className={`${input} mt-1`}
                        value={roomForm[k]}
                        onChange={(e) => setRoomForm((r) => ({ ...r, [k]: e.target.value }))}
                      />
                    </label>
                  ))}
                  {(['beds', 'maxOccupancy', 'pricePerNight'] as const).map((k) => (
                    <label key={k} className="text-sm font-medium">
                      {k === 'pricePerNight' ? 'Price per night' : k === 'maxOccupancy' ? 'Maximum occupancy' : 'Beds'}
                      <input
                        className={`${input} mt-1`}
                        type="number"
                        min={k === 'pricePerNight' ? 0 : 1}
                        value={roomForm[k]}
                        onChange={(e) => setRoomForm((r) => ({ ...r, [k]: Number(e.target.value) }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => void saveRoom()}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
                  >
                    {editingRoom ? 'Save room' : 'Add room'}
                  </button>
                  {editingRoom && (
                    <button
                      onClick={() => {
                        setEditingRoom('');
                        setRoomForm(blankRoom);
                      }}
                      className="rounded-xl border px-4 py-2 text-sm"
                    >
                      Stop editing
                    </button>
                  )}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="font-semibold">Existing rooms</h2>
                {hotel.rooms?.length ? (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {hotel.rooms.map((r) => (
                      <li key={r._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-semibold">
                            {r.roomName}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              {r.active ? 'Active' : 'Inactive'}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {r.type} · {r.beds} beds · occupancy {r.maxOccupancy} · {r.pricePerNight} / night
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => {
                              setEditingRoom(r._id);
                              setRoomForm({
                                roomName: r.roomName,
                                type: r.type,
                                beds: r.beds,
                                maxOccupancy: r.maxOccupancy,
                                pricePerNight: r.pricePerNight,
                              });
                            }}
                            className="rounded-lg border px-3 py-1.5 text-xs"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() =>
                              void run(
                                () => api(`/hotels/${hotelId}/rooms/${r._id}/deactivate`, { method: 'POST' }),
                                'Room deactivated.',
                              )
                            }
                            className="rounded-lg border px-3 py-1.5 text-xs"
                          >
                            Deactivate
                          </button>
                          <button
                            onClick={() =>
                              setConfirm({
                                title: 'Delete room?',
                                message: 'This permanently deletes this room if it has never been reserved.',
                                action: async () => {
                                  await api(`/hotels/${hotelId}/rooms/${r._id}`, {
                                    method: 'DELETE',
                                    body: JSON.stringify({ confirm: true }),
                                  });
                                  await loadHotel();
                                },
                              })
                            }
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs text-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState text="No rooms have been added." />
                )}
              </div>
            </section>
          )}
          {tab === 'availability' && (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Availability & blocked dates</h2>
                <button onClick={() => void refreshAvailability()} className="rounded-lg border px-3 py-2 text-xs">
                  Refresh
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="text-xs font-medium">
                  Room
                  <select
                    className={`${input} mt-1`}
                    value={rangeForm.roomId}
                    onChange={(e) => setRangeForm((r) => ({ ...r, roomId: e.target.value }))}
                  >
                    <option value="">Choose room</option>
                    {hotel.rooms?.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.roomName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium">
                  Start
                  <input
                    className={`${input} mt-1`}
                    type="date"
                    value={rangeForm.start}
                    onChange={(e) => setRangeForm((r) => ({ ...r, start: e.target.value }))}
                  />
                </label>
                <label className="text-xs font-medium">
                  End
                  <input
                    className={`${input} mt-1`}
                    type="date"
                    min={rangeForm.start}
                    value={rangeForm.end}
                    onChange={(e) => setRangeForm((r) => ({ ...r, end: e.target.value }))}
                  />
                </label>
                <div className="flex flex-wrap items-end gap-2">
                  {rangeForm.originalStart ? (
                    <button
                      onClick={() =>
                        void run(
                          () =>
                            api(`/hotels/${hotelId}/rooms/${rangeForm.roomId}/availability`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                start: rangeForm.start,
                                end: rangeForm.end,
                                originalStart: rangeForm.originalStart,
                                originalEnd: rangeForm.originalEnd,
                              }),
                            }),
                          'Availability range updated.',
                        ).then(() => {
                          setRangeForm({ roomId: '', start: '', end: '', originalStart: '', originalEnd: '' });
                          void refreshAvailability();
                        })
                      }
                      className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white"
                    >
                      Update range
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        void run(
                          () =>
                            api(`/hotels/${hotelId}/rooms/${rangeForm.roomId}/availability`, {
                              method: 'POST',
                              body: JSON.stringify({ start: rangeForm.start, end: rangeForm.end }),
                            }),
                          'Availability range added.',
                        ).then(refreshAvailability)
                      }
                      className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white"
                    >
                      Add availability
                    </button>
                  )}
                  <button
                    onClick={() =>
                      void run(
                        () =>
                          api(`/hotels/${hotelId}/rooms/${rangeForm.roomId}/block`, {
                            method: 'POST',
                            body: JSON.stringify({ start: rangeForm.start, end: rangeForm.end }),
                          }),
                        'Dates blocked.',
                      ).then(refreshAvailability)
                    }
                    className="rounded-xl border border-amber-300 px-3 py-2.5 text-xs font-semibold text-amber-800"
                  >
                    Block dates
                  </button>
                </div>
              </div>
              {availability?.rooms.map((r) => (
                <div key={r.roomId} className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold">
                    {r.roomName} {r.active ? '' : '(inactive)'}
                  </h3>
                  <p className="mt-2 text-xs font-semibold text-emerald-700">Available ranges</p>
                  {r.availableRanges.length ? (
                    r.availableRanges.map((a, i) => (
                      <div
                        key={i}
                        className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
                      >
                        <span>
                          {new Date(a.start).toLocaleDateString()} – {new Date(a.end).toLocaleDateString()}
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setRangeForm({
                                roomId: r.roomId,
                                start: a.start.slice(0, 10),
                                end: a.end.slice(0, 10),
                                originalStart: a.start.slice(0, 10),
                                originalEnd: a.end.slice(0, 10),
                              });
                            }}
                            className="text-blue-700"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() =>
                              void run(
                                () =>
                                  api(`/hotels/${hotelId}/rooms/${r.roomId}/availability`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({
                                      start: a.start.slice(0, 10),
                                      end: a.end.slice(0, 10),
                                      remove: true,
                                    }),
                                  }),
                                'Availability range removed.',
                              ).then(refreshAvailability)
                            }
                            className="text-red-700"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">No availability windows configured.</p>
                  )}
                  <p className="mt-3 text-xs font-semibold text-amber-700">Blocked ranges</p>
                  {r.blockedRanges.map((b, i) => (
                    <p key={i} className="mt-1 text-xs text-slate-600">
                      {new Date(b.start).toLocaleDateString()} – {new Date(b.end).toLocaleDateString()}
                    </p>
                  ))}
                  <p className="mt-3 text-xs font-semibold text-slate-700">Reservations</p>
                  {r.reservations.map((b, i) => (
                    <p key={i} className="mt-1 text-xs text-slate-600">
                      {b.reference ?? 'Reservation'} · {b.status} · {new Date(b.checkIn).toLocaleDateString()} –{' '}
                      {new Date(b.checkOut).toLocaleDateString()}
                    </p>
                  ))}
                </div>
              ))}
            </section>
          )}
          {tab === 'policies' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold">Hotel policies</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Check-in time
                  <input
                    type="time"
                    className={`${input} mt-1`}
                    value={policies.checkInTime}
                    onChange={(e) => setPolicies((p) => ({ ...p, checkInTime: e.target.value }))}
                  />
                </label>
                <label className="text-sm font-medium">
                  Check-out time
                  <input
                    type="time"
                    className={`${input} mt-1`}
                    value={policies.checkOutTime}
                    onChange={(e) => setPolicies((p) => ({ ...p, checkOutTime: e.target.value }))}
                  />
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Policy notes
                  <textarea
                    rows={3}
                    className={`${input} mt-1`}
                    value={policies.policyNotes}
                    onChange={(e) => setPolicies((p) => ({ ...p, policyNotes: e.target.value }))}
                  />
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Accepted payments (comma separated)
                  <input
                    className={`${input} mt-1`}
                    value={policies.acceptedPayments}
                    onChange={(e) => setPolicies((p) => ({ ...p, acceptedPayments: e.target.value }))}
                  />
                </label>
                <label className="text-sm font-medium sm:col-span-2">
                  Cancellation tiers (daysBefore:refundPercent, comma separated)
                  <input
                    className={`${input} mt-1`}
                    value={policies.cancellationTiers}
                    onChange={(e) => setPolicies((p) => ({ ...p, cancellationTiers: e.target.value }))}
                  />
                  <span className="text-xs text-slate-500">Example: 7:100,1:50,0:0</span>
                </label>
              </div>
              <button
                disabled={busy}
                onClick={() => void savePolicies()}
                className="mt-4 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Save policies
              </button>
            </section>
          )}
          {tab === 'reservations' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Hotel reservations</h2>
                <button onClick={() => void refreshReservations()} className="rounded-lg border px-3 py-2 text-xs">
                  Refresh
                </button>
              </div>
              {reservations.items.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs text-slate-500">
                        <th className="p-2">Reference</th>
                        <th className="p-2">Guest</th>
                        <th className="p-2">Dates</th>
                        <th className="p-2">Status</th>
                        <th className="p-2">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reservations.items.map((b, i) => (
                        <tr key={String(b._id ?? i)} className="border-b border-slate-100">
                          <td className="p-2">{String(b.reference ?? b._id ?? '—')}</td>
                          <td className="p-2">
                            {String((b.userId as { name?: string } | undefined)?.name ?? 'Guest')}
                          </td>
                          <td className="p-2">
                            {b.checkIn ? new Date(String(b.checkIn)).toLocaleDateString() : '—'} –{' '}
                            {b.checkOut ? new Date(String(b.checkOut)).toLocaleDateString() : '—'}
                          </td>
                          <td className="p-2">{String(b.status ?? '—')}</td>
                          <td className="p-2">{b.total === undefined ? '—' : String(b.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState text="No reservations found." />
              )}
            </section>
          )}
        </>
      ) : !loading ? (
        <EmptyState text="Load your assigned hotel to manage its details and reservations." />
      ) : null}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm)
            void confirm
              .action()
              .then(() => {
                setConfirm(null);
                setSuccess('Room deleted.');
              })
              .catch((e: unknown) => setError(errorMessage(e)));
        }}
      />
    </div>
  );
}
export default function HotelModeratorPage() {
  return (
    <ProtectedRoute roles={['hotel_moderator', 'admin']}>
      <ModeratorContent />
    </ProtectedRoute>
  );
}
