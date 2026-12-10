import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client.ts';
import type {
  BookingDto,
  EventDto,
  UserSummary,
  WaitlistEntryDto,
} from '../types.ts';
import { formatCents, formatEventDate } from '../utils/format.tsx';

interface OrganizerStudioViewProps {
  user: UserSummary | null;
  token: string | null;
  onRequireAuth: () => void;
  onCatalogChanged: () => void;
}

export function OrganizerStudioView({
  user,
  token,
  onRequireAuth,
  onCatalogChanged,
}: OrganizerStudioViewProps) {
  const [events, setEvents] = useState<EventDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntryDto[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Event Form State
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Music');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [startsAt, setStartsAt] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400_000);
    return d.toISOString().slice(0, 16);
  });
  const [staffEmailsInput, setStaffEmailsInput] = useState('abigail@dsa40.demo');
  const [publishNow, setPublishNow] = useState(true);
  const [tiersInput, setTiersInput] = useState<
    Array<{ name: string; priceNaira: string; capacity: string }>
  >([{ name: 'Regular Admission', priceNaira: '15000.00', capacity: '50' }]);

  // Staff assignment & quick tier add for selected event
  const [editStaffInput, setEditStaffInput] = useState('');
  const [newTierName, setNewTierName] = useState('');
  const [newTierPrice, setNewTierPrice] = useState('10000.00');
  const [newTierCapacity, setNewTierCapacity] = useState('25');

  const loadEvents = useCallback(async () => {
    if (!token || user?.role !== 'ORGANIZER') return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listOrganizerEvents(token);
      setEvents(res.events);
      if (res.events.length > 0 && !res.events.some((e) => e.id === selectedEventId)) {
        setSelectedEventId(res.events[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load organizer events');
    } finally {
      setLoading(false);
    }
  }, [token, user?.role, selectedEventId]);

  const loadEventDetails = useCallback(async () => {
    if (!token || user?.role !== 'ORGANIZER' || !selectedEventId) return;
    try {
      const res = await api.getOrganizerEventBookings(token, selectedEventId);
      setBookings(res.bookings);
      setWaitlist(res.waitlist);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load event bookings');
    }
  }, [token, user?.role, selectedEventId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    loadEventDetails();
  }, [loadEventDetails]);

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;

  useEffect(() => {
    if (selectedEvent) {
      setEditStaffInput((selectedEvent.assignedStaffEmails ?? []).join(', '));
    }
  }, [selectedEvent]);

  if (!user || !token) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-zinc-950">
          Organizer Studio
        </h1>
        <p className="text-sm text-zinc-600">
          Sign in with an Organizer account (or try AKURA BEMGBA JAMES in the demo menu) to
          publish events and manage ticket tiers.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="py-2.5 px-5 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors"
        >
          Sign In as Organizer
        </button>
      </div>
    );
  }

  if (user.role !== 'ORGANIZER') {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-zinc-950">
          Organizer Access Only
        </h1>
        <p className="text-sm text-zinc-600">
          You are currently signed in as {user.name} ({user.role}). Switch to an
          Organizer account to create and inspect your own events.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="py-2.5 px-5 text-sm font-medium text-white bg-zinc-950 hover:bg-zinc-800 transition-colors"
        >
          Switch Account
        </button>
      </div>
    );
  }

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setNotice(null);

    try {
      const tiers = tiersInput.map((t) => ({
        name: t.name.trim(),
        priceCents: Math.round(Number(t.priceNaira) * 100),
        capacity: Number(t.capacity),
      }));
      const staffEmails = staffEmailsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.createOrganizerEvent(token, {
        title,
        subtitle,
        description,
        category,
        venue,
        city,
        startsAt: new Date(startsAt).toISOString(),
        published: publishNow,
        tiers,
        staffEmails,
      });

      setShowCreateForm(false);
      setTitle('');
      setSubtitle('');
      setDescription('');
      setVenue('');
      setCity('');
      setNotice(`Created "${res.event.title}"`);
      setSelectedEventId(res.event.id);
      await loadEvents();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create event');
    }
  }

  async function handleTogglePublish(ev: EventDto) {
    if (!token) return;
    setError(null);
    try {
      await api.updateOrganizerEvent(token, ev.id, { published: !ev.published });
      await loadEvents();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update publish state');
    }
  }

  async function handleSaveStaff(e: FormEvent) {
    e.preventDefault();
    if (!token || !selectedEvent) return;
    setError(null);
    setNotice(null);
    try {
      const staffEmails = editStaffInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.updateOrganizerEvent(token, selectedEvent.id, { staffEmails });
      setNotice('Updated assigned door staff');
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to assign staff');
    }
  }

  async function handleAddTier(e: FormEvent) {
    e.preventDefault();
    if (!token || !selectedEvent) return;
    setError(null);
    setNotice(null);
    try {
      await api.updateOrganizerEvent(token, selectedEvent.id, {
        addTier: {
          name: newTierName.trim(),
          priceCents: Math.round(Number(newTierPrice) * 100),
          capacity: Number(newTierCapacity),
        },
      });
      setNewTierName('');
      setNotice('Added new ticket tier');
      await loadEvents();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to add tier');
    }
  }

  const confirmedRevenueCents = bookings
    .filter((b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN')
    .reduce((sum, b) => sum + b.totalCents, 0);
  const netRetainedCancelledCents = bookings
    .filter((b) => b.status === 'CANCELLED')
    .reduce((sum, b) => sum + (b.totalCents - b.refundCents), 0);
  const totalRevenueCents = confirmedRevenueCents + netRetainedCancelledCents;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight text-zinc-950">
            Organizer Studio
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Publish events, configure integer-kobo tiers, assign door staff, and inspect
            bookings for your own events.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              loadEvents();
              loadEventDetails();
            }}
            disabled={loading}
            className="inline-flex items-center gap-2 py-2 px-3.5 text-xs font-medium border border-zinc-300 bg-white hover:border-zinc-950 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-2 py-2 px-4 text-xs font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showCreateForm ? 'Close Form' : 'New Event'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-4 border border-emerald-200 bg-emerald-50 text-sm text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-4 border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Create Event Drawer / Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateEvent}
          className="bg-white border border-zinc-200 p-6 md:p-8 space-y-6"
        >
          <h2 className="text-xl font-display font-semibold text-zinc-950">
            Create New Event
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Event Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Evening Chamber Session"
                className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 bg-white focus:outline-none focus:border-zinc-950"
              >
                <option value="Tech">Tech</option>
                <option value="Music">Music</option>
                <option value="Design">Design</option>
                <option value="Culinary">Culinary</option>
                <option value="Exhibition">Exhibition</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Venue
              </label>
              <input
                type="text"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="MUSON Centre"
                className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                City
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Lagos"
                className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Start Date & Time
              </label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Assigned Staff Emails (comma-separated)
              </label>
              <input
                type="text"
                value={staffEmailsInput}
                onChange={(e) => setStaffEmailsInput(e.target.value)}
                placeholder="abigail@dsa40.demo"
                className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Subtitle
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Short one-line programme summary"
              className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Doors, programme details, and accessibility information..."
              className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700">Ticket Tiers</span>
              <button
                type="button"
                onClick={() =>
                  setTiersInput((prev) => [
                    ...prev,
                    { name: 'VIP', priceNaira: '30000.00', capacity: '20' },
                  ])
                }
                className="text-xs font-medium text-zinc-900 underline"
              >
                Add Tier
              </button>
            </div>
            {tiersInput.map((tier, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-3 items-center">
                <input
                  type="text"
                  required
                  value={tier.name}
                  onChange={(e) => {
                    const copy = [...tiersInput];
                    copy[idx] = { ...copy[idx], name: e.target.value };
                    setTiersInput(copy);
                  }}
                  placeholder="Tier name"
                  className="col-span-5 px-3 py-2 text-sm border border-zinc-300"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={tier.priceNaira}
                  onChange={(e) => {
                    const copy = [...tiersInput];
                    copy[idx] = { ...copy[idx], priceNaira: e.target.value };
                    setTiersInput(copy);
                  }}
                  placeholder="Price (₦)"
                  className="col-span-3 px-3 py-2 text-sm border border-zinc-300 tabular-nums"
                />
                <input
                  type="number"
                  min="1"
                  required
                  value={tier.capacity}
                  onChange={(e) => {
                    const copy = [...tiersInput];
                    copy[idx] = { ...copy[idx], capacity: e.target.value };
                    setTiersInput(copy);
                  }}
                  placeholder="Capacity"
                  className="col-span-3 px-3 py-2 text-sm border border-zinc-300 tabular-nums"
                />
                <button
                  type="button"
                  disabled={tiersInput.length === 1}
                  onClick={() =>
                    setTiersInput((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Remove tier"
                  className="col-span-1 p-2 text-zinc-400 hover:text-red-700 disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="w-4 h-4 accent-[#C83E2B]"
            />
            <span>Publish immediately to public catalog</span>
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="py-2 px-4 text-xs font-medium border border-zinc-300 text-zinc-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="py-2 px-5 text-xs font-medium text-white bg-[#C83E2B] hover:bg-[#b03423]"
            >
              Create Event
            </button>
          </div>
        </form>
      )}

      {/* Workspace Split: Event List + Selected Event Console */}
      {events.length === 0 ? (
        <div className="bg-white border border-zinc-200 p-10 text-center space-y-3">
          <p className="text-sm text-zinc-600">You have not created any events yet.</p>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="py-2 px-4 text-xs font-medium text-white bg-[#C83E2B]"
          >
            Create First Event
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Event Sidebar List */}
          <div className="lg:col-span-4 bg-white border border-zinc-200 divide-y divide-zinc-200">
            {events.map((ev) => {
              const active = ev.id === selectedEventId;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    active ? 'bg-zinc-100' : 'hover:bg-zinc-50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>{ev.published ? 'Published' : 'Draft'}</span>
                    <span className="tabular-nums">
                      {ev.totalCapacity - ev.seatsRemaining}/{ev.totalCapacity} sold
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-950 mt-1 truncate">
                    {ev.title}
                  </div>
                  <div className="text-xs text-zinc-500 mt-0.5">
                    {ev.city} · {formatEventDate(ev.startsAt)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Event Management & Ledger */}
          {selectedEvent && (
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white border border-zinc-200 p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5">
                  <div>
                    <div className="text-xs text-zinc-500">
                      {selectedEvent.category} · {selectedEvent.venue},{' '}
                      {selectedEvent.city}
                    </div>
                    <h2 className="text-2xl font-display font-bold text-zinc-950 mt-1">
                      {selectedEvent.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(selectedEvent)}
                    className={`py-2 px-4 text-xs font-medium border transition-colors ${
                      selectedEvent.published
                        ? 'border-zinc-300 text-zinc-800 hover:border-zinc-950'
                        : 'border-transparent bg-zinc-950 text-white hover:bg-zinc-800'
                    }`}
                  >
                    {selectedEvent.published ? 'Unpublish Event' : 'Publish Event'}
                  </button>
                </div>

                {/* Summary Strip */}
                <div className="grid grid-cols-3 gap-4 text-sm tabular-nums">
                  <div className="border border-zinc-200 p-4">
                    <div className="text-xs text-zinc-500">Net Revenue</div>
                    <div className="text-lg font-semibold text-zinc-950 mt-1">
                      {formatCents(totalRevenueCents)}
                    </div>
                  </div>
                  <div className="border border-zinc-200 p-4">
                    <div className="text-xs text-zinc-500">Seats Allocated</div>
                    <div className="text-lg font-semibold text-zinc-950 mt-1">
                      {selectedEvent.totalCapacity - selectedEvent.seatsRemaining} /{' '}
                      {selectedEvent.totalCapacity}
                    </div>
                  </div>
                  <div className="border border-zinc-200 p-4">
                    <div className="text-xs text-zinc-500">Active Waitlist</div>
                    <div className="text-lg font-semibold text-zinc-950 mt-1">
                      {waitlist.length}
                    </div>
                  </div>
                </div>

                {/* Tiers Overview + Add Tier */}
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-zinc-700">
                    Ticket Tiers
                  </h3>
                  <div className="border border-zinc-200 divide-y divide-zinc-200">
                    {selectedEvent.tiers.map((tier) => (
                      <div
                        key={tier.id}
                        className="px-4 py-2.5 flex items-center justify-between text-xs tabular-nums"
                      >
                        <span className="font-medium text-zinc-950">{tier.name}</span>
                        <div className="flex items-center gap-6 text-zinc-600">
                          <span>{formatCents(tier.priceCents)}</span>
                          <span>
                            {tier.seatsSold} / {tier.capacity} sold
                          </span>
                          <span>{tier.waitlistCount} waiting</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleAddTier}
                    className="grid grid-cols-12 gap-2 pt-2"
                  >
                    <input
                      type="text"
                      required
                      value={newTierName}
                      onChange={(e) => setNewTierName(e.target.value)}
                      placeholder="New tier name"
                      className="col-span-5 px-3 py-1.5 text-xs border border-zinc-300"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={newTierPrice}
                      onChange={(e) => setNewTierPrice(e.target.value)}
                      placeholder="Price (₦)"
                      className="col-span-3 px-3 py-1.5 text-xs border border-zinc-300 tabular-nums"
                    />
                    <input
                      type="number"
                      min="1"
                      required
                      value={newTierCapacity}
                      onChange={(e) => setNewTierCapacity(e.target.value)}
                      placeholder="Cap"
                      className="col-span-2 px-3 py-1.5 text-xs border border-zinc-300 tabular-nums"
                    />
                    <button
                      type="submit"
                      className="col-span-2 py-1.5 px-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800"
                    >
                      Add Tier
                    </button>
                  </form>
                </div>

                {/* Staff Assignment */}
                <form
                  onSubmit={handleSaveStaff}
                  className="pt-4 border-t border-zinc-200 flex flex-col sm:flex-row gap-2 sm:items-end"
                >
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">
                      Assigned Door Staff Emails
                    </label>
                    <input
                      type="text"
                      value={editStaffInput}
                      onChange={(e) => setEditStaffInput(e.target.value)}
                      placeholder="abigail@dsa40.demo"
                      className="w-full px-3 py-1.5 text-xs border border-zinc-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="py-1.5 px-4 text-xs font-medium border border-zinc-300 hover:border-zinc-950 transition-colors"
                  >
                    Save Staff
                  </button>
                </form>
              </div>

              {/* Own Event Bookings Table */}
              <div className="bg-white border border-zinc-200">
                <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-zinc-950">
                    Event Bookings ({bookings.length})
                  </h3>
                </div>
                {bookings.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-500">
                    No bookings recorded for this event yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200 text-zinc-500">
                        <tr>
                          <th className="py-2.5 px-4 font-medium">Ref</th>
                          <th className="py-2.5 px-4 font-medium">Attendee</th>
                          <th className="py-2.5 px-4 font-medium">Tier</th>
                          <th className="py-2.5 px-4 font-medium text-right">Qty</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                          <th className="py-2.5 px-4 font-medium text-right">Total</th>
                          <th className="py-2.5 px-4 font-medium text-right">Refund</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 tabular-nums">
                        {bookings.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2.5 px-4 font-mono text-zinc-900">
                              {b.bookingRef}
                            </td>
                            <td className="py-2.5 px-4 text-zinc-800">
                              {b.attendeeName}
                            </td>
                            <td className="py-2.5 px-4 text-zinc-600">{b.tierName}</td>
                            <td className="py-2.5 px-4 text-right">{b.qty}</td>
                            <td className="py-2.5 px-4 text-zinc-700">{b.status}</td>
                            <td className="py-2.5 px-4 text-right font-medium">
                              {formatCents(b.totalCents)}
                            </td>
                            <td className="py-2.5 px-4 text-right text-zinc-600">
                              {formatCents(b.refundCents)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
