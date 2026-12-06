import { ArrowLeft, Check, Clock, Lock } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client.ts';
import type { BookingDto, EventDto, TicketTierDto, UserSummary } from '../types.ts';
import {
  EventCoverImage,
  formatCents,
  formatCountdown,
  formatEventDate,
  formatEventTime,
} from '../utils/format.tsx';
import { QrPassSvg } from './QrPassSvg.tsx';

interface EventDetailPanelProps {
  event: EventDto;
  user: UserSummary | null;
  token: string | null;
  initialHeldBooking?: BookingDto | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onEventUpdated: () => void;
  onNavigateTickets: () => void;
}

export function EventDetailPanel({
  event,
  user,
  token,
  initialHeldBooking = null,
  onBack,
  onRequireAuth,
  onEventUpdated,
  onNavigateTickets,
}: EventDetailPanelProps) {
  const [selectedTierId, setSelectedTierId] = useState<string>(
    event.tiers[0]?.id ?? ''
  );
  const [qty, setQty] = useState<number>(1);
  const [heldBooking, setHeldBooking] = useState<BookingDto | null>(initialHeldBooking);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingDto | null>(null);
  const [waitlistJoinedTier, setWaitlistJoinedTier] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [cardholderName, setCardholderName] = useState(user?.name ?? '');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('08/29');
  const [cvc, setCvc] = useState('424');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!heldBooking) return;
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, [heldBooking]);

  useEffect(() => {
    if (user?.name && !cardholderName) {
      setCardholderName(user.name);
    }
  }, [user?.name, cardholderName]);

  useEffect(() => {
    if (event.tiers.length > 0 && !event.tiers.some((t) => t.id === selectedTierId)) {
      setSelectedTierId(event.tiers[0].id);
    }
  }, [event.tiers, selectedTierId]);

  const selectedTier: TicketTierDto | undefined = event.tiers.find(
    (t) => t.id === selectedTierId
  );

  const isAttendee = user?.role === 'ATTENDEE';
  const isHoldExpired =
    heldBooking?.holdExpiresAt !== null &&
    heldBooking?.holdExpiresAt !== undefined &&
    nowMs > new Date(heldBooking.holdExpiresAt).getTime();

  async function handleHoldSeats() {
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (!isAttendee) {
      setError('Switch to an Attendee account to book tickets.');
      return;
    }
    if (!selectedTier) return;

    setError(null);
    setBusy(true);
    try {
      const res = await api.holdSeats(token, {
        eventId: event.id,
        tierId: selectedTier.id,
        qty,
      });
      setHeldBooking(res.booking);
      setWaitlistJoinedTier(null);
      onEventUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reserve seats');
      onEventUpdated();
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinWaitlist() {
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    if (!isAttendee) {
      setError('Switch to an Attendee account to join a waitlist.');
      return;
    }
    if (!selectedTier) return;

    setError(null);
    setBusy(true);
    try {
      await api.joinWaitlist(token, {
        eventId: event.id,
        tierId: selectedTier.id,
        qty: Math.min(qty, 4),
      });
      setWaitlistJoinedTier(selectedTier.name);
      onEventUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to join waitlist');
    } finally {
      setBusy(false);
    }
  }

  async function handlePayBooking(e: FormEvent) {
    e.preventDefault();
    if (!token || !heldBooking) return;
    setError(null);
    setBusy(true);
    try {
      const res = await api.payBooking(token, heldBooking.id, {
        cardholderName,
        cardNumber,
        expiry,
        cvc,
      });
      setHeldBooking(null);
      setConfirmedBooking(res.booking);
      onEventUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Payment could not be completed');
      if (err instanceof ApiError && err.code === 'EXPIRED') {
        setHeldBooking(null);
        onEventUpdated();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReleaseHold() {
    if (!token || !heldBooking) return;
    setBusy(true);
    setError(null);
    try {
      await api.cancelBooking(token, heldBooking.id);
      setHeldBooking(null);
      onEventUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to release hold');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Events</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Visual & Editorial Details */}
        <div className="lg:col-span-7 space-y-8">
          <div className="aspect-[16/10] w-full overflow-hidden border border-zinc-200 bg-zinc-100">
            <EventCoverImage
              src={event.imageUrl}
              alt={event.title}
              category={event.category}
              className="w-full h-full"
            />
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span className="font-medium text-zinc-800">{event.category}</span>
              <span aria-hidden="true">·</span>
              <span>{event.city}</span>
              <span aria-hidden="true">·</span>
              <span>{formatEventDate(event.startsAt)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatEventTime(event.startsAt)}</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-display font-bold tracking-tight text-zinc-950 [text-wrap:balance]">
              {event.title}
            </h1>
            {event.subtitle && (
              <p className="text-lg text-zinc-600">{event.subtitle}</p>
            )}
            <p className="text-sm text-zinc-700 leading-relaxed max-w-2xl">
              {event.description}
            </p>
          </div>

          <div className="pt-6 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h2 className="text-xs font-semibold text-zinc-500 mb-2">Venue & Organizer</h2>
              <p className="text-sm font-medium text-zinc-950">{event.venue}</p>
              <p className="text-sm text-zinc-600">{event.city}</p>
              <p className="text-xs text-zinc-500 mt-2">
                Presented by {event.organizerName}
              </p>
            </div>
            <div>
              <h2 className="text-xs font-semibold text-zinc-500 mb-2">Refund Schedule</h2>
              <ul className="space-y-1 text-xs text-zinc-600 tabular-nums">
                <li>7+ days before start: 100% refund</li>
                <li>48 hours – 7 days: 50% refund</li>
                <li>24 – 48 hours: 25% refund</li>
                <li>Under 24 hours: Non-refundable</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Right Column: Contiguous Purchase / Checkout Module */}
        <div className="lg:col-span-5 bg-white border border-zinc-200 p-6 md:p-8 lg:sticky lg:top-8">
          {confirmedBooking ? (
            <div className="space-y-6">
              <div className="flex items-center gap-2 text-emerald-700 text-sm font-medium">
                <Check className="w-4 h-4" />
                <span>Booking Confirmed</span>
              </div>
              <div>
                <h2 className="text-2xl font-display font-bold text-zinc-950">
                  {confirmedBooking.bookingRef}
                </h2>
                <p className="text-sm text-zinc-600 mt-1">
                  {confirmedBooking.qty} × {confirmedBooking.tierName} ·{' '}
                  <span className="tabular-nums font-medium text-zinc-950">
                    {formatCents(confirmedBooking.totalCents)}
                  </span>
                </p>
              </div>
              {confirmedBooking.qrToken && (
                <div className="flex items-center gap-5 py-4 border-y border-zinc-200">
                  <QrPassSvg value={confirmedBooking.qrToken} size={120} />
                  <div className="space-y-1.5 text-xs text-zinc-600">
                    <p className="font-medium text-zinc-950">Signed Door Pass Ready</p>
                    <p>Present this QR code to event staff for instant verification.</p>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onNavigateTickets}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-zinc-950 hover:bg-zinc-800 transition-colors"
                >
                  Open My Tickets
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmedBooking(null)}
                  className="py-2.5 px-4 text-sm font-medium text-zinc-700 border border-zinc-300 hover:border-zinc-950 transition-colors"
                >
                  Book More
                </button>
              </div>
            </div>
          ) : heldBooking ? (
            isHoldExpired ? (
              <div className="space-y-4">
                <div className="border-b border-zinc-200 pb-4">
                  <p className="text-xs font-medium text-red-700">Hold Expired</p>
                  <h2 className="text-lg font-display font-semibold text-zinc-950 mt-0.5">
                    Your seat hold timed out
                  </h2>
                </div>
                <p className="text-sm text-zinc-600">
                  Unpaid seats are released automatically back to inventory or the next
                  waitlist attendee when the 5-minute checkout timer expires.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setHeldBooking(null);
                    onEventUpdated();
                  }}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-zinc-950 hover:bg-zinc-800 transition-colors"
                >
                  Select Tickets Again
                </button>
              </div>
            ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
                <div>
                  <p className="text-xs font-medium text-amber-700">Seats Held For You</p>
                  <h2 className="text-lg font-display font-semibold text-zinc-950 mt-0.5">
                    Complete Checkout
                  </h2>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatCountdown(heldBooking.holdExpiresAt, nowMs)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-sm py-2 border-b border-zinc-100">
                <span className="text-zinc-600">
                  {heldBooking.qty} × {heldBooking.tierName}
                </span>
                <span className="font-semibold text-zinc-950 tabular-nums">
                  {formatCents(heldBooking.totalCents)}
                </span>
              </div>

              <form onSubmit={handlePayBooking} className="space-y-3.5">
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Simulated card checkout — no real money is charged</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Card Number
                  </label>
                  <input
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Expiry (MM/YY)
                    </label>
                    <input
                      type="text"
                      required
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 focus:outline-none focus:border-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      CVC
                    </label>
                    <input
                      type="text"
                      required
                      value={cvc}
                      onChange={(e) => setCvc(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 focus:outline-none focus:border-zinc-950"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 px-4 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] disabled:opacity-50 transition-colors"
                >
                  {busy
                    ? 'Processing...'
                    : `Pay ${formatCents(heldBooking.totalCents)}`}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReleaseHold}
                  className="w-full py-2 px-4 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
                >
                  Release Hold & Cancel
                </button>
              </form>
            </div>
            )
          ) : (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-display font-semibold text-zinc-950">
                  Select Tickets
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Inventory is reserved atomically for 5 minutes once held.
                </p>
              </div>

              <div className="space-y-2.5">
                {event.tiers.map((tier) => {
                  const isSelected = tier.id === selectedTierId;
                  const soldOut = tier.seatsRemaining === 0;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => {
                        setSelectedTierId(tier.id);
                        setError(null);
                        setWaitlistJoinedTier(null);
                      }}
                      className={`w-full text-left p-4 border transition-colors ${
                        isSelected
                          ? 'border-zinc-950 bg-zinc-50'
                          : 'border-zinc-200 hover:border-zinc-400 bg-white'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-sm font-semibold text-zinc-950">
                          {tier.name}
                        </span>
                        <span className="text-sm font-semibold text-zinc-950 tabular-nums">
                          {formatCents(tier.priceCents)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 tabular-nums">
                        <span>
                          {soldOut
                            ? `Sold out (${tier.waitlistCount} on waitlist)`
                            : `${tier.seatsRemaining} of ${tier.capacity} seats left`}
                        </span>
                        {tier.seatsRemaining > 0 && tier.seatsRemaining <= 3 && (
                          <span className="text-amber-700 font-medium">Low availability</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedTier && (
                <div className="pt-4 border-t border-zinc-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="qty-select"
                      className="text-xs font-medium text-zinc-700"
                    >
                      Quantity
                    </label>
                    <select
                      id="qty-select"
                      value={qty}
                      onChange={(e) => setQty(Number(e.target.value))}
                      className="px-3 py-1.5 text-sm border border-zinc-300 bg-white tabular-nums focus:outline-none focus:border-zinc-950"
                    >
                      {Array.from(
                        {
                          length:
                            selectedTier.seatsRemaining > 0
                              ? Math.min(10, selectedTier.seatsRemaining)
                              : 4,
                        },
                        (_, i) => i + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'ticket' : 'tickets'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-zinc-600">Subtotal</span>
                    <span className="font-semibold text-zinc-950 tabular-nums">
                      {formatCents(selectedTier.priceCents * qty)}
                    </span>
                  </div>

                  {error && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                      {error}
                    </p>
                  )}

                  {waitlistJoinedTier && (
                    <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2.5 space-y-1">
                      <p className="font-medium">
                        Joined waitlist for {waitlistJoinedTier}
                      </p>
                      <button
                        type="button"
                        onClick={onNavigateTickets}
                        className="underline font-medium"
                      >
                        View waitlist position in My Tickets
                      </button>
                    </div>
                  )}

                  {selectedTier.seatsRemaining > 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleHoldSeats}
                      className="w-full py-3 px-4 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] disabled:opacity-50 transition-colors"
                    >
                      {!user
                        ? 'Sign In to Reserve Tickets'
                        : busy
                        ? 'Reserving...'
                        : 'Reserve Tickets'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleJoinWaitlist}
                      className="w-full py-3 px-4 text-sm font-medium text-white bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                    >
                      {!user
                        ? 'Sign In to Join Waitlist'
                        : busy
                        ? 'Joining...'
                        : 'Join Waitlist (FIFO)'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
