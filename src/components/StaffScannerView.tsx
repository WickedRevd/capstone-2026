import { AlertTriangle, CheckCircle2, RefreshCw, ScanLine } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client.ts';
import type {
  BookingDto,
  CheckInResultDto,
  EventDto,
  UserSummary,
} from '../types.ts';
import { formatEventDate } from '../utils/format.tsx';

interface StaffScannerViewProps {
  user: UserSummary | null;
  token: string | null;
  onRequireAuth: () => void;
}

export function StaffScannerView({
  user,
  token,
  onRequireAuth,
}: StaffScannerViewProps) {
  const [events, setEvents] = useState<EventDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [roster, setRoster] = useState<BookingDto[]>([]);
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [scanOutcome, setScanOutcome] = useState<{
    ok: boolean;
    message: string;
    detail?: CheckInResultDto;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAssignedEvents = useCallback(async () => {
    if (!token || user?.role !== 'STAFF') return;
    try {
      const res = await api.listStaffEvents(token);
      setEvents(res.events);
      if (res.events.length > 0 && !res.events.some((e) => e.id === selectedEventId)) {
        setSelectedEventId(res.events[0].id);
      }
    } catch {
      setEvents([]);
    }
  }, [token, user?.role, selectedEventId]);

  const loadRoster = useCallback(async () => {
    if (!token || user?.role !== 'STAFF' || !selectedEventId) return;
    try {
      const res = await api.getStaffRoster(token, selectedEventId);
      setRoster(res.roster);
    } catch {
      setRoster([]);
    }
  }, [token, user?.role, selectedEventId]);

  useEffect(() => {
    loadAssignedEvents();
  }, [loadAssignedEvents]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  if (!user || !token) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-zinc-950">
          Door Check-In Console
        </h1>
        <p className="text-sm text-zinc-600">
          Sign in with an assigned Staff account (such as Abigail Adebayo in the demo menu)
          to verify signed QR passes at the door.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="py-2.5 px-5 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] transition-colors"
        >
          Sign In as Staff
        </button>
      </div>
    );
  }

  if (user.role !== 'STAFF') {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-display font-bold text-zinc-950">
          Staff Credentials Required
        </h1>
        <p className="text-sm text-zinc-600">
          You are signed in as {user.name} ({user.role}). Only staff assigned to an
          event can access its door scanner and roster.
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

  async function verifyToken(tokenString: string) {
    if (!token || !selectedEventId) return;
    setBusy(true);
    setScanOutcome(null);
    try {
      const res = await api.checkInQr(token, {
        eventId: selectedEventId,
        qrToken: tokenString,
      });
      setScanOutcome({
        ok: true,
        message: `Entry verified for ${res.result.attendeeName} (${res.result.qty} × ${res.result.tierName})`,
        detail: res.result,
      });
      setQrTokenInput('');
      await loadRoster();
    } catch (err) {
      setScanOutcome({
        ok: false,
        message:
          err instanceof ApiError
            ? err.message
            : 'Ticket verification rejected',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleFormScan(e: FormEvent) {
    e.preventDefault();
    await verifyToken(qrTokenInput);
  }

  const checkedInCount = roster.filter((b) => b.status === 'CHECKED_IN').length;

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-6">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tight text-zinc-950">
            Door Check-In
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Verify HMAC-signed QR ticket passes for your assigned events. Forged and
            repeated scans are automatically rejected.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadAssignedEvents();
            loadRoster();
          }}
          className="inline-flex items-center gap-2 py-2 px-3.5 text-xs font-medium border border-zinc-300 bg-white hover:border-zinc-950 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Roster</span>
        </button>
      </div>

      {events.length === 0 ? (
        <div className="bg-white border border-zinc-200 p-8 text-center text-sm text-zinc-600">
          You are not currently assigned to any events. Ask an organizer to add{' '}
          <span className="font-mono">{user.email}</span> to their event staff list.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Scanner Panel */}
          <div className="lg:col-span-5 bg-white border border-zinc-200 p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Assigned Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setScanOutcome(null);
                }}
                className="w-full px-3 py-2 text-sm border border-zinc-300 bg-white focus:outline-none focus:border-zinc-950"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({formatEventDate(ev.startsAt)})
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleFormScan} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Signed QR Payload Token
                </label>
                <textarea
                  rows={4}
                  required
                  value={qrTokenInput}
                  onChange={(e) => setQrTokenInput(e.target.value)}
                  placeholder="Paste scanned STG1... token from an attendee ticket pass"
                  className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#C83E2B] hover:bg-[#b03423] disabled:opacity-50 transition-colors"
              >
                <ScanLine className="w-4 h-4" />
                <span>{busy ? 'Verifying...' : 'Verify & Check In'}</span>
              </button>
            </form>

            {scanOutcome && (
              <div
                className={`p-4 border text-xs space-y-1.5 ${
                  scanOutcome.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-red-300 bg-red-50 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {scanOutcome.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  )}
                  <span>{scanOutcome.ok ? 'Valid Entry' : 'Entry Rejected'}</span>
                </div>
                <p>{scanOutcome.message}</p>
                {scanOutcome.detail && (
                  <p className="font-mono text-[11px] text-emerald-800">
                    Ref {scanOutcome.detail.bookingRef}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Assigned Event Guest Roster */}
          <div className="lg:col-span-7 bg-white border border-zinc-200">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-950">
                Door Roster
              </h2>
              <span className="text-xs text-zinc-600 tabular-nums">
                {checkedInCount} of {roster.length} checked in
              </span>
            </div>

            {roster.length === 0 ? (
              <p className="p-6 text-xs text-zinc-500">
                No confirmed bookings for this event yet.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200">
                {roster.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-medium text-zinc-950">
                          {b.bookingRef}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${
                            b.status === 'CHECKED_IN'
                              ? 'text-emerald-700'
                              : 'text-zinc-600'
                          }`}
                        >
                          {b.status === 'CHECKED_IN' ? 'Checked In' : 'Confirmed'}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-zinc-950">
                        {b.attendeeName}
                      </div>
                      <div className="text-xs text-zinc-500 tabular-nums">
                        {b.qty} × {b.tierName}
                      </div>
                    </div>

                    {b.qrToken && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => verifyToken(b.qrToken!)}
                          className="py-1.5 px-3 text-xs font-medium border border-zinc-300 hover:border-zinc-950 transition-colors"
                        >
                          {b.status === 'CHECKED_IN' ? 'Re-scan (Reject Test)' : 'Scan Pass'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            verifyToken(`${b.qrToken!.slice(0, -4)}FORG`)
                          }
                          className="py-1.5 px-3 text-xs font-medium text-zinc-600 border border-zinc-200 hover:border-red-400 hover:text-red-700 transition-colors"
                        >
                          Test Forged
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
