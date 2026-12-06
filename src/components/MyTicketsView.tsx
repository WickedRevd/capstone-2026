import { Check, Clock, Copy, RefreshCw, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client.ts';
import type { BookingDto, UserSummary, WaitlistEntryDto } from '../types.ts';
import {
  formatCents,
  formatCountdown,
  formatEventDate,
  formatEventTime,
} from '../utils/format.tsx';
import { QrPassSvg } from './QrPassSvg.tsx';

interface MyTicketsViewProps {
  user: UserSummary | null;
  token: string | null;
  onRequireAuth: () => void;
  onBrowseEvents: () => void;
  onResumeCheckout: (booking: BookingDto) => void;
  onInventoryChanged: () => void;
}

export function MyTicketsView({
  user,
  token,
  onRequireAuth,
  onBrowseEvents,
  onResumeCheckout,
  onInventoryChanged,
}: MyTicketsViewProps) {
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntryDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingDto | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadMine = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMyBookings(token);
      setBookings(data.bookings);
      setWaitlist(data.waitlist);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load tickets');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  if (!user || !token) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-zinc-950">
          Sign in to view your tickets
        </h1>
        <p className="text-sm text-zinc-600">
          Access your QR passes, active checkout holds, refund options, and waitlist offers.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="py-2.5 px-5 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors"
        >
          Sign In
        </button>
      </div>
    );
  }

  async function handleConfirmCancel() {
    if (!token || !cancelTarget) return;
    setError(null);
    try {
      const res = await api.cancelBooking(token, cancelTarget.id);
      setNotice(
        `Booking ${res.booking.bookingRef} cancelled. Refund issued: ${formatCents(
          res.booking.refundCents
        )}. Seats released to inventory or waitlist.`
      );
      setCancelTarget(null);
      await loadMine();
      onInventoryChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cancellation failed');
      setCancelTarget(null);
    }
  }

  async function handleClaimOffer(entry: WaitlistEntryDto) {
    if (!token) return;
    setError(null);
    try {
      const res = await api.claimWaitlist(token, entry.id);
      await loadMine();
      onInventoryChanged();
      onResumeCheckout(res.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not claim offer');
      await loadMine();
    }
  }

  async function handleLeaveWaitlist(entry: WaitlistEntryDto) {
    if (!token) return;
    setError(null);
    try {
      await api.leaveWaitlist(token, entry.id);
      await loadMine();
      onInventoryChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update waitlist');
    }
  }

  async function handleCopyToken(id: string, qrToken: string) {
    try {
      await navigator.clipboard.writeText(qrToken);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  const offers = waitlist.filter((w) => w.status === 'OFFERED');
  const activeWaitlist = waitlist.filter((w) => w.status === 'WAITING');
  const activeHolds = bookings.filter((b) => b.status === 'HELD');
  const activeTickets = bookings.filter(
    (b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN'
  );
  const pastBookings = bookings.filter(
    (b) => b.status === 'CANCELLED' || b.status === 'EXPIRED'
  );

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight text-zinc-950">
            My Tickets & Waitlist
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Signed QR passes, active checkout holds, and time-tiered cancellations for{' '}
            {user.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMine}
          disabled={loading}
          className="inline-flex items-center gap-2 py-2 px-3.5 text-xs font-medium border border-zinc-300 bg-white hover:border-zinc-950 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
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

      {/* Priority 1: Active Waitlist Offers */}
      {offers.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-display font-semibold text-zinc-950">
            Waitlist Offer Available
          </h2>
          <div className="space-y-3">
            {offers.map((entry) => (
              <div
                key={entry.id}
                className="bg-white border border-amber-300 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-amber-800 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      Offer expires in {formatCountdown(entry.offerExpiresAt, nowMs)}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-zinc-950">
                    {entry.eventTitle} — {entry.tierName}
                  </h3>
                  <p className="text-xs text-zinc-600 tabular-nums">
                    {entry.qty} {entry.qty === 1 ? 'seat' : 'seats'} ·{' '}
                    {formatCents(entry.tierPriceCents * entry.qty)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleClaimOffer(entry)}
                    className="py-2 px-4 text-xs font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors whitespace-nowrap"
                  >
                    Claim & Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLeaveWaitlist(entry)}
                    className="py-2 px-4 text-xs font-medium text-zinc-700 border border-zinc-300 hover:border-zinc-950 transition-colors whitespace-nowrap"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Priority 2: Active Checkout Holds */}
      {activeHolds.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-display font-semibold text-zinc-950">
            Pending Payment Holds
          </h2>
          <div className="space-y-3">
            {activeHolds.map((booking) => (
              <div
                key={booking.id}
                className="bg-white border border-zinc-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-amber-700 font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      Hold expires in {formatCountdown(booking.holdExpiresAt, nowMs)}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-zinc-950">
                    {booking.eventTitle} · {booking.tierName}
                  </h3>
                  <p className="text-xs text-zinc-600 tabular-nums">
                    Ref {booking.bookingRef} · {booking.qty} seats ·{' '}
                    {formatCents(booking.totalCents)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeCheckout(booking)}
                    className="py-2 px-4 text-xs font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors whitespace-nowrap"
                  >
                    Complete Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelTarget(booking)}
                    className="py-2 px-4 text-xs font-medium text-zinc-700 border border-zinc-300 hover:border-zinc-950 transition-colors whitespace-nowrap"
                  >
                    Release Hold
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Priority 3: Confirmed & Checked-In Passes */}
      <section className="space-y-4">
        <h2 className="text-lg font-display font-semibold text-zinc-950">
          Confirmed Ticket Passes
        </h2>
        {activeTickets.length === 0 ? (
          <div className="bg-white border border-zinc-200 p-8 text-center space-y-3">
            <Ticket className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-sm text-zinc-600">You have no confirmed tickets yet.</p>
            <button
              type="button"
              onClick={onBrowseEvents}
              className="py-2 px-4 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 transition-colors"
            >
              Browse Events
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {activeTickets.map((b) => (
              <div
                key={b.id}
                className="bg-white border border-zinc-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="space-y-3 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="font-mono font-medium text-zinc-950">
                      {b.bookingRef}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        b.status === 'CHECKED_IN' ? 'text-emerald-700' : 'text-zinc-800'
                      }`}
                    >
                      {b.status === 'CHECKED_IN' ? 'Checked In' : 'Confirmed'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatEventDate(b.eventStartsAt)} at{' '}
                      {formatEventTime(b.eventStartsAt)}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-display font-semibold text-zinc-950">
                      {b.eventTitle}
                    </h3>
                    <p className="text-sm text-zinc-600 mt-0.5">
                      {b.eventVenue}, {b.eventCity}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-700 tabular-nums pt-1">
                    <span>
                      {b.qty} × {b.tierName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-zinc-950">
                      Paid {formatCents(b.totalCents)}
                    </span>
                    {b.refundQuote && b.status === 'CONFIRMED' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-zinc-500">
                          {b.refundQuote.tierLabel}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {b.qrToken && (
                      <button
                        type="button"
                        onClick={() => handleCopyToken(b.id, b.qrToken!)}
                        className="inline-flex items-center gap-1.5 py-1.5 px-3 text-xs font-medium border border-zinc-300 hover:border-zinc-950 transition-colors"
                      >
                        {copiedId === b.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Copied Signed Token</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Signed QR Token</span>
                          </>
                        )}
                      </button>
                    )}

                    {b.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="py-1.5 px-3 text-xs font-medium text-red-700 border border-red-200 hover:border-red-600 transition-colors"
                      >
                        Cancel & Refund
                      </button>
                    )}
                  </div>
                </div>

                {b.qrToken && (
                  <div className="shrink-0 flex flex-col items-center gap-1.5">
                    <QrPassSvg value={b.qrToken} size={132} />
                    <span className="text-[11px] font-mono text-zinc-500">
                      {b.bookingRef}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Priority 4: Waiting Queue */}
      {activeWaitlist.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-display font-semibold text-zinc-950">
            Waitlist Queue
          </h2>
          <div className="bg-white border border-zinc-200 divide-y divide-zinc-200">
            {activeWaitlist.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-zinc-950">
                    {entry.eventTitle} — {entry.tierName}
                  </div>
                  <div className="text-xs text-zinc-600 tabular-nums">
                    Queue position #{entry.position} · Requested {entry.qty}{' '}
                    {entry.qty === 1 ? 'seat' : 'seats'} ·{' '}
                    {formatEventDate(entry.eventStartsAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleLeaveWaitlist(entry)}
                  className="py-1.5 px-3 text-xs font-medium text-zinc-700 border border-zinc-300 hover:border-zinc-950 transition-colors self-start sm:self-center"
                >
                  Leave Waitlist
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Past Cancelled / Expired History */}
      {pastBookings.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-display font-semibold text-zinc-700">
            Past & Cancelled Bookings
          </h2>
          <div className="bg-white border border-zinc-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 text-zinc-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Reference</th>
                  <th className="py-2.5 px-4 font-medium">Event</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  <th className="py-2.5 px-4 font-medium text-right">Refunded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 tabular-nums">
                {pastBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 px-4 font-mono text-zinc-900">{b.bookingRef}</td>
                    <td className="py-2.5 px-4 text-zinc-700">
                      {b.eventTitle} ({b.qty} × {b.tierName})
                    </td>
                    <td className="py-2.5 px-4 text-zinc-600">{b.status}</td>
                    <td className="py-2.5 px-4 text-right text-zinc-700">
                      {formatCents(b.totalCents)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-medium text-zinc-950">
                      {formatCents(b.refundCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Cancellation & Refund Confirmation Dialog */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-zinc-200 p-6 space-y-5">
            <div>
              <h3 className="text-lg font-display font-semibold text-zinc-950">
                {cancelTarget.status === 'HELD'
                  ? 'Release seat hold?'
                  : `Cancel booking ${cancelTarget.bookingRef}?`}
              </h3>
              <p className="text-sm text-zinc-600 mt-1">
                {cancelTarget.qty} × {cancelTarget.tierName} for{' '}
                {cancelTarget.eventTitle}
              </p>
            </div>

            {cancelTarget.status === 'CONFIRMED' && cancelTarget.refundQuote && (
              <div className="p-4 bg-zinc-50 border border-zinc-200 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-zinc-600">Policy Window</span>
                  <span className="font-medium text-zinc-950">
                    {cancelTarget.refundQuote.refundPercent}% refund
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-600">Amount Paid</span>
                  <span>{formatCents(cancelTarget.totalCents)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-zinc-200 text-sm font-semibold text-zinc-950">
                  <span>Refund Issued</span>
                  <span>{formatCents(cancelTarget.refundQuote.refundCents)}</span>
                </div>
                <p className="text-[11px] text-zinc-500 pt-1">
                  {cancelTarget.refundQuote.tierLabel}. Seats are released immediately
                  and offered to the next waitlist attendee if applicable.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="py-2 px-4 text-xs font-medium text-zinc-700 border border-zinc-300 hover:border-zinc-950 transition-colors"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="py-2 px-4 text-xs font-medium text-white bg-red-700 hover:bg-red-800 transition-colors"
              >
                {cancelTarget.status === 'HELD' ? 'Release Hold' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
