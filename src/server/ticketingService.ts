import { DatabaseSync } from 'node:sqlite';
import {
  assertValidBookingTransition,
  shouldReleaseSeatsOnTransition,
} from '../domain/bookingStateMachine.ts';
import { DomainError } from '../domain/errors.ts';
import { generateBookingRef, generateId } from '../domain/ids.ts';
import { filterAndSortEvents, type EventSortKey } from '../domain/mergeSort.ts';
import { assertWholeCents, multiplyCents } from '../domain/money.ts';
import { signTicketPayload, verifyTicketToken } from '../domain/qrSigning.ts';
import { calculateRefund } from '../domain/refundPolicy.ts';
import type {
  BookingDto,
  BookingStatus,
  CheckInResultDto,
  EventDto,
  TicketTierDto,
  UserRole,
  UserSummary,
  WaitlistEntryDto,
  WaitlistStatus,
} from '../types.ts';
import { hashPassword, signSessionToken, verifyPassword } from './auth.ts';

export type Clock = () => number;

export interface ServiceConfig {
  clock?: Clock;
  sessionSecret: string;
  qrSecret: string;
  holdDurationMs?: number;
  waitlistOfferDurationMs?: number;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: number;
}

interface EventRow {
  id: string;
  organizer_id: string;
  organizer_name: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  venue: string;
  city: string;
  starts_at: number;
  image_url: string;
  published: number;
  created_at: number;
}

interface TierRow {
  id: string;
  event_id: string;
  name: string;
  price_cents: number;
  capacity: number;
  seats_sold: number;
  waitlist_count: number;
}

interface BookingRow {
  id: string;
  booking_ref: string;
  event_id: string;
  event_title: string;
  event_venue: string;
  event_city: string;
  event_starts_at: number;
  tier_id: string;
  tier_name: string;
  user_id: string;
  attendee_name: string;
  attendee_email: string;
  qty: number;
  unit_price_cents: number;
  total_cents: number;
  refund_cents: number;
  status: BookingStatus;
  hold_expires_at: number | null;
  confirmed_at: number | null;
  cancelled_at: number | null;
  checked_in_at: number | null;
  qr_token: string | null;
  created_at: number;
}

interface WaitlistRow {
  id: string;
  event_id: string;
  event_title: string;
  event_starts_at: number;
  tier_id: string;
  tier_name: string;
  tier_price_cents: number;
  user_id: string;
  attendee_name: string;
  attendee_email: string;
  qty: number;
  status: WaitlistStatus;
  offer_expires_at: number | null;
  created_at: number;
}

const DEFAULT_HOLD_MS = 5 * 60 * 1000;
const DEFAULT_WAITLIST_OFFER_MS = 2 * 60 * 1000;

export class TicketingService {
  readonly db: DatabaseSync;
  private readonly clock: Clock;
  private readonly sessionSecret: string;
  private readonly qrSecret: string;
  private readonly holdDurationMs: number;
  private readonly waitlistOfferDurationMs: number;

  constructor(db: DatabaseSync, config: ServiceConfig) {
    this.db = db;
    this.clock = config.clock ?? (() => Date.now());
    this.sessionSecret = config.sessionSecret;
    this.qrSecret = config.qrSecret;
    this.holdDurationMs = config.holdDurationMs ?? DEFAULT_HOLD_MS;
    this.waitlistOfferDurationMs = config.waitlistOfferDurationMs ?? DEFAULT_WAITLIST_OFFER_MS;
  }

  now(): number {
    return this.clock();
  }

  private runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if transaction already closed
      }
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // Auth & Users
  // ---------------------------------------------------------------------------

  registerUser(input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): { user: UserSummary; token: string } {
    const name = input.name?.trim();
    const email = input.email?.trim().toLowerCase();
    const password = input.password ?? '';
    const role = input.role;

    if (!name || name.length < 2) {
      throw new DomainError('VALIDATION_ERROR', 'Full name must be at least 2 characters');
    }
    if (!email || !email.includes('@') || email.length < 5) {
      throw new DomainError('VALIDATION_ERROR', 'Enter a valid email address');
    }
    if (password.length < 8) {
      throw new DomainError('VALIDATION_ERROR', 'Password must be at least 8 characters');
    }
    if (role !== 'ATTENDEE' && role !== 'ORGANIZER' && role !== 'STAFF') {
      throw new DomainError('VALIDATION_ERROR', 'Role must be ATTENDEE, ORGANIZER, or STAFF');
    }

    const existing = this.db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email) as { id: string } | undefined;
    if (existing) {
      throw new DomainError('CONFLICT', 'An account with that email already exists');
    }

    const id = generateId('usr');
    const createdAt = this.now();
    const passwordHash = hashPassword(password);

    this.db
      .prepare(
        'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, name, email, passwordHash, role, createdAt);

    const user: UserSummary = { id, name, email, role };
    const token = signSessionToken(user, this.sessionSecret, createdAt);
    return { user, token };
  }

  loginUser(input: { email: string; password: string }): { user: UserSummary; token: string } {
    const email = input.email?.trim().toLowerCase();
    const password = input.password ?? '';
    if (!email || !password) {
      throw new DomainError('VALIDATION_ERROR', 'Email and password are required');
    }

    const row = this.db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
      .get(email) as UserRow | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new DomainError('UNAUTHORIZED', 'Invalid email or password');
    }

    const user: UserSummary = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
    };
    const token = signSessionToken(user, this.sessionSecret, this.now());
    return { user, token };
  }

  getUserById(userId: string): UserSummary | null {
    const row = this.db
      .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
      .get(userId) as UserSummary | undefined;
    return row ?? null;
  }

  // ---------------------------------------------------------------------------
  // Events & Ticket Tiers
  // ---------------------------------------------------------------------------

  listPublicEvents(options?: {
    query?: string;
    category?: string;
    onlyAvailable?: boolean;
    sort?: EventSortKey;
  }): EventDto[] {
    this.sweepExpired();
    const rows = this.db
      .prepare(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.published = 1`
      )
      .all() as unknown as EventRow[];

    const dtos = rows.map((row) => this.hydrateEvent(row, false));
    return filterAndSortEvents(dtos, options);
  }

  getPublicEventById(eventId: string, requester?: UserSummary | null): EventDto {
    this.sweepExpired();
    const row = this.db
      .prepare(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = ?`
      )
      .get(eventId) as unknown as EventRow | undefined;

    if (!row) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }

    const isOwner = requester?.role === 'ORGANIZER' && requester.id === row.organizer_id;
    if (row.published !== 1 && !isOwner) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }

    return this.hydrateEvent(row, isOwner);
  }

  listOrganizerEvents(organizerId: string): EventDto[] {
    this.sweepExpired();
    const rows = this.db
      .prepare(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.organizer_id = ?
         ORDER BY e.starts_at ASC`
      )
      .all(organizerId) as unknown as EventRow[];

    return rows.map((row) => this.hydrateEvent(row, true));
  }

  listStaffAssignedEvents(staffUserId: string): EventDto[] {
    this.sweepExpired();
    const rows = this.db
      .prepare(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         JOIN event_staff es ON es.event_id = e.id
         WHERE es.user_id = ?
         ORDER BY e.starts_at ASC`
      )
      .all(staffUserId) as unknown as EventRow[];

    return rows.map((row) => this.hydrateEvent(row, false));
  }

  createEvent(
    organizer: UserSummary,
    input: {
      title: string;
      subtitle?: string;
      description: string;
      category: string;
      venue: string;
      city: string;
      startsAt: string;
      imageUrl?: string;
      published?: boolean;
      tiers: Array<{ name: string; priceCents: number; capacity: number }>;
      staffEmails?: string[];
    }
  ): EventDto {
    if (organizer.role !== 'ORGANIZER') {
      throw new DomainError('FORBIDDEN', 'Only organizers can create events');
    }

    const title = input.title?.trim();
    const subtitle = (input.subtitle ?? '').trim();
    const description = input.description?.trim() ?? '';
    const category = input.category?.trim();
    const venue = input.venue?.trim();
    const city = input.city?.trim();
    const startsAtMs = new Date(input.startsAt).getTime();

    if (!title || title.length < 3) {
      throw new DomainError('VALIDATION_ERROR', 'Event title must be at least 3 characters');
    }
    if (!category || !venue || !city) {
      throw new DomainError('VALIDATION_ERROR', 'Category, venue, and city are required');
    }
    if (!Number.isFinite(startsAtMs)) {
      throw new DomainError('VALIDATION_ERROR', 'Valid event start date & time is required');
    }
    if (!Array.isArray(input.tiers) || input.tiers.length === 0) {
      throw new DomainError('VALIDATION_ERROR', 'At least one ticket tier is required');
    }

    for (const tier of input.tiers) {
      if (!tier.name?.trim()) {
        throw new DomainError('VALIDATION_ERROR', 'Every ticket tier requires a name');
      }
      assertWholeCents(tier.priceCents, 'tier.priceCents');
      if (!Number.isInteger(tier.capacity) || tier.capacity <= 0) {
        throw new DomainError('VALIDATION_ERROR', 'Tier capacity must be a positive integer');
      }
    }

    const eventId = generateId('evt');
    const createdAt = this.now();
    const imageUrl = (input.imageUrl ?? '').trim();
    const published = input.published ? 1 : 0;

    return this.runTransaction(() => {
      this.db
        .prepare(
          `INSERT INTO events
           (id, organizer_id, title, subtitle, description, category, venue, city, starts_at, image_url, published, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          eventId,
          organizer.id,
          title,
          subtitle,
          description,
          category,
          venue,
          city,
          startsAtMs,
          imageUrl,
          published,
          createdAt
        );

      const insertTier = this.db.prepare(
        `INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, seats_sold)
         VALUES (?, ?, ?, ?, ?, 0)`
      );
      for (const tier of input.tiers) {
        insertTier.run(
          generateId('tier'),
          eventId,
          tier.name.trim(),
          tier.priceCents,
          tier.capacity
        );
      }

      if (input.staffEmails && input.staffEmails.length > 0) {
        this.assignStaffEmailsInternal(eventId, input.staffEmails);
      }

      const row = this.db
        .prepare(
          `SELECT e.*, u.name AS organizer_name
           FROM events e
           JOIN users u ON u.id = e.organizer_id
           WHERE e.id = ?`
        )
        .get(eventId) as unknown as EventRow;

      return this.hydrateEvent(row, true);
    });
  }

  updateEvent(
    organizer: UserSummary,
    eventId: string,
    patch: {
      title?: string;
      subtitle?: string;
      description?: string;
      category?: string;
      venue?: string;
      city?: string;
      startsAt?: string;
      published?: boolean;
      staffEmails?: string[];
      addTier?: { name: string; priceCents: number; capacity: number };
    }
  ): EventDto {
    if (organizer.role !== 'ORGANIZER') {
      throw new DomainError('FORBIDDEN', 'Only organizers can update events');
    }

    return this.runTransaction(() => {
      const existing = this.db
        .prepare('SELECT * FROM events WHERE id = ?')
        .get(eventId) as unknown as EventRow | undefined;

      if (!existing) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      if (existing.organizer_id !== organizer.id) {
        throw new DomainError('FORBIDDEN', 'You can only manage your own events');
      }

      const title = patch.title !== undefined ? patch.title.trim() : existing.title;
      const subtitle = patch.subtitle !== undefined ? patch.subtitle.trim() : existing.subtitle;
      const description =
        patch.description !== undefined ? patch.description.trim() : existing.description;
      const category = patch.category !== undefined ? patch.category.trim() : existing.category;
      const venue = patch.venue !== undefined ? patch.venue.trim() : existing.venue;
      const city = patch.city !== undefined ? patch.city.trim() : existing.city;
      const startsAt =
        patch.startsAt !== undefined ? new Date(patch.startsAt).getTime() : existing.starts_at;
      const published =
        patch.published !== undefined ? (patch.published ? 1 : 0) : existing.published;

      if (!title || !category || !venue || !city || !Number.isFinite(startsAt)) {
        throw new DomainError('VALIDATION_ERROR', 'Invalid event fields');
      }

      this.db
        .prepare(
          `UPDATE events
           SET title = ?, subtitle = ?, description = ?, category = ?, venue = ?, city = ?, starts_at = ?, published = ?
           WHERE id = ?`
        )
        .run(title, subtitle, description, category, venue, city, startsAt, published, eventId);

      if (patch.addTier) {
        if (!patch.addTier.name?.trim()) {
          throw new DomainError('VALIDATION_ERROR', 'Tier name is required');
        }
        assertWholeCents(patch.addTier.priceCents, 'priceCents');
        if (!Number.isInteger(patch.addTier.capacity) || patch.addTier.capacity <= 0) {
          throw new DomainError('VALIDATION_ERROR', 'Tier capacity must be positive');
        }
        this.db
          .prepare(
            `INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, seats_sold)
             VALUES (?, ?, ?, ?, ?, 0)`
          )
          .run(
            generateId('tier'),
            eventId,
            patch.addTier.name.trim(),
            patch.addTier.priceCents,
            patch.addTier.capacity
          );
      }

      if (patch.staffEmails !== undefined) {
        this.db.prepare('DELETE FROM event_staff WHERE event_id = ?').run(eventId);
        this.assignStaffEmailsInternal(eventId, patch.staffEmails);
      }

      const updated = this.db
        .prepare(
          `SELECT e.*, u.name AS organizer_name
           FROM events e
           JOIN users u ON u.id = e.organizer_id
           WHERE e.id = ?`
        )
        .get(eventId) as unknown as EventRow;

      return this.hydrateEvent(updated, true);
    });
  }

  private assignStaffEmailsInternal(eventId: string, staffEmails: string[]): void {
    const cleanEmails = Array.from(
      new Set(staffEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    const findUser = this.db.prepare('SELECT id, role FROM users WHERE email = ?');
    const insertAssign = this.db.prepare(
      'INSERT OR IGNORE INTO event_staff (event_id, user_id) VALUES (?, ?)'
    );

    for (const email of cleanEmails) {
      const staff = findUser.get(email) as { id: string; role: UserRole } | undefined;
      if (!staff || staff.role !== 'STAFF') {
        throw new DomainError(
          'VALIDATION_ERROR',
          `No staff account found for ${email}. Staff must register with the Staff role first.`
        );
      }
      insertAssign.run(eventId, staff.id);
    }
  }

  // ---------------------------------------------------------------------------
  // Hard Problem 1: Atomic Seat Reservation (Zero Overselling)
  // ---------------------------------------------------------------------------

  createBookingHold(
    user: UserSummary,
    input: { eventId: string; tierId: string; qty: number }
  ): BookingDto {
    if (user.role !== 'ATTENDEE') {
      throw new DomainError('FORBIDDEN', 'Only attendees can book tickets');
    }
    if (!Number.isInteger(input.qty) || input.qty <= 0 || input.qty > 10) {
      throw new DomainError('VALIDATION_ERROR', 'Quantity must be an integer between 1 and 10');
    }

    const nowMs = this.now();

    return this.runTransaction(() => {
      this.sweepExpiredInternal(nowMs);

      const tier = this.db
        .prepare(
          `SELECT t.id, t.event_id, t.name, t.price_cents, t.capacity, t.seats_sold, e.published
           FROM ticket_tiers t
           JOIN events e ON e.id = t.event_id
           WHERE t.id = ? AND t.event_id = ?`
        )
        .get(input.tierId, input.eventId) as
        | {
            id: string;
            event_id: string;
            name: string;
            price_cents: number;
            capacity: number;
            seats_sold: number;
            published: number;
          }
        | undefined;

      if (!tier || tier.published !== 1) {
        throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      }

      const updateResult = this.db
        .prepare(
          `UPDATE ticket_tiers
           SET seats_sold = seats_sold + ?
           WHERE id = ? AND (capacity - seats_sold) >= ?`
        )
        .run(input.qty, tier.id, input.qty);

      if (updateResult.changes !== 1) {
        throw new DomainError('SOLD_OUT', 'Not enough seats remaining in this tier', {
          seatsRemaining: Math.max(0, tier.capacity - tier.seats_sold),
        });
      }

      const bookingId = generateId('bkg');
      const bookingRef = generateBookingRef();
      const totalCents = multiplyCents(tier.price_cents, input.qty);
      const holdExpiresAt = nowMs + this.holdDurationMs;

      this.db
        .prepare(
          `INSERT INTO bookings
           (id, booking_ref, event_id, tier_id, user_id, qty, unit_price_cents, total_cents, refund_cents, status, hold_expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'HELD', ?, ?)`
        )
        .run(
          bookingId,
          bookingRef,
          tier.event_id,
          tier.id,
          user.id,
          input.qty,
          tier.price_cents,
          totalCents,
          holdExpiresAt,
          nowMs
        );

      return this.getBookingByIdInternal(bookingId);
    });
  }

  confirmBookingPayment(
    user: UserSummary,
    bookingId: string,
    payment: { cardholderName: string; cardNumber: string; expiry: string; cvc: string }
  ): BookingDto {
    const cardDigits = (payment.cardNumber ?? '').replace(/\D/g, '');
    if (!payment.cardholderName?.trim()) {
      throw new DomainError('VALIDATION_ERROR', 'Cardholder name is required');
    }
    if (cardDigits.length < 12 || cardDigits.length > 19) {
      throw new DomainError('VALIDATION_ERROR', 'Enter a valid simulated card number');
    }
    if (!/^\d{2}\/\d{2}$/.test((payment.expiry ?? '').trim())) {
      throw new DomainError('VALIDATION_ERROR', 'Expiry must use MM/YY format');
    }
    if (!/^\d{3,4}$/.test((payment.cvc ?? '').trim())) {
      throw new DomainError('VALIDATION_ERROR', 'CVC must be 3 or 4 digits');
    }
    if (cardDigits.endsWith('0000')) {
      throw new DomainError('VALIDATION_ERROR', 'Simulated card declined — try another test card');
    }

    const nowMs = this.now();
    let expiredDuringPayment = false;

    const confirmed = this.runTransaction(() => {
      const booking = this.db
        .prepare('SELECT * FROM bookings WHERE id = ?')
        .get(bookingId) as unknown as BookingRow | undefined;

      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }
      if (booking.user_id !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only pay for your own bookings');
      }

      if (
        booking.status === 'HELD' &&
        booking.hold_expires_at !== null &&
        nowMs > booking.hold_expires_at
      ) {
        this.expireHoldInternal(booking, nowMs);
        expiredDuringPayment = true;
        return null;
      }

      assertValidBookingTransition(booking.status, 'CONFIRMED');

      const qrToken = signTicketPayload(
        {
          v: 1,
          ref: booking.booking_ref,
          eventId: booking.event_id,
          tierId: booking.tier_id,
          qty: booking.qty,
          issuedAt: nowMs,
        },
        this.qrSecret
      );

      this.db
        .prepare(
          `UPDATE bookings
           SET status = 'CONFIRMED', confirmed_at = ?, hold_expires_at = NULL, qr_token = ?
           WHERE id = ?`
        )
        .run(nowMs, qrToken, booking.id);

      return this.getBookingByIdInternal(booking.id);
    });

    if (expiredDuringPayment || !confirmed) {
      throw new DomainError('EXPIRED', 'Your checkout hold expired and the seats were released');
    }

    return confirmed;
  }

  // ---------------------------------------------------------------------------
  // Hard Problem 2: Tiered Refunds & Single-Release Seat Restoration
  // ---------------------------------------------------------------------------

  cancelBooking(user: UserSummary, bookingId: string): BookingDto {
    const nowMs = this.now();

    return this.runTransaction(() => {
      this.sweepExpiredInternal(nowMs);

      const booking = this.db
        .prepare(
          `SELECT b.*, e.starts_at AS event_starts_at
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(bookingId) as unknown as (BookingRow & { event_starts_at: number }) | undefined;

      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }
      if (booking.user_id !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only cancel your own bookings');
      }

      const releaseSeats = shouldReleaseSeatsOnTransition(booking.status, 'CANCELLED');

      let refundCents = 0;
      if (booking.status === 'CONFIRMED') {
        const quote = calculateRefund({
          totalCents: booking.total_cents,
          eventStartsAtMs: booking.event_starts_at,
          cancelledAtMs: nowMs,
        });
        refundCents = quote.refundCents;
      }

      const updateBooking = this.db
        .prepare(
          `UPDATE bookings
           SET status = 'CANCELLED', refund_cents = ?, cancelled_at = ?, hold_expires_at = NULL
           WHERE id = ? AND status = ?`
        )
        .run(refundCents, nowMs, booking.id, booking.status);

      if (updateBooking.changes !== 1) {
        throw new DomainError('CONFLICT', 'Booking state changed concurrently');
      }

      if (releaseSeats) {
        this.db
          .prepare('UPDATE ticket_tiers SET seats_sold = seats_sold - ? WHERE id = ?')
          .run(booking.qty, booking.tier_id);
        this.dispatchWaitlistOffersForTierInternal(booking.tier_id, nowMs);
      }

      return this.getBookingByIdInternal(booking.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Hard Problem 3: FIFO Waitlist & Timed Offer Cascade
  // ---------------------------------------------------------------------------

  joinWaitlist(
    user: UserSummary,
    input: { eventId: string; tierId: string; qty: number }
  ): WaitlistEntryDto {
    if (user.role !== 'ATTENDEE') {
      throw new DomainError('FORBIDDEN', 'Only attendees can join a waitlist');
    }
    if (!Number.isInteger(input.qty) || input.qty <= 0 || input.qty > 4) {
      throw new DomainError('VALIDATION_ERROR', 'Waitlist quantity must be between 1 and 4');
    }

    const nowMs = this.now();

    return this.runTransaction(() => {
      this.sweepExpiredInternal(nowMs);

      const tier = this.db
        .prepare(
          `SELECT t.id, t.event_id, t.capacity, t.seats_sold, e.published
           FROM ticket_tiers t
           JOIN events e ON e.id = t.event_id
           WHERE t.id = ? AND t.event_id = ?`
        )
        .get(input.tierId, input.eventId) as
        | { id: string; event_id: string; capacity: number; seats_sold: number; published: number }
        | undefined;

      if (!tier || tier.published !== 1) {
        throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      }
      if (tier.capacity - tier.seats_sold >= input.qty) {
        throw new DomainError(
          'CONFLICT',
          'Tickets are currently available — reserve directly instead of joining the waitlist'
        );
      }

      const existing = this.db
        .prepare(
          `SELECT id FROM waitlist_entries
           WHERE tier_id = ? AND user_id = ? AND status IN ('WAITING', 'OFFERED')`
        )
        .get(tier.id, user.id) as { id: string } | undefined;

      if (existing) {
        throw new DomainError('CONFLICT', 'You already have an active waitlist request for this tier');
      }

      const entryId = generateId('wl');
      this.db
        .prepare(
          `INSERT INTO waitlist_entries
           (id, event_id, tier_id, user_id, qty, status, offer_expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, 'WAITING', NULL, ?)`
        )
        .run(entryId, tier.event_id, tier.id, user.id, input.qty, nowMs);

      return this.getWaitlistEntryByIdInternal(entryId);
    });
  }

  claimWaitlistOffer(user: UserSummary, waitlistId: string): BookingDto {
    const nowMs = this.now();
    let expiredOffer = false;

    const heldBooking = this.runTransaction(() => {
      const entry = this.db
        .prepare(
          `SELECT w.*, t.price_cents
           FROM waitlist_entries w
           JOIN ticket_tiers t ON t.id = w.tier_id
           WHERE w.id = ?`
        )
        .get(waitlistId) as unknown as (WaitlistRow & { price_cents: number }) | undefined;

      if (!entry) {
        throw new DomainError('NOT_FOUND', 'Waitlist entry not found');
      }
      if (entry.user_id !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only claim your own waitlist offer');
      }
      if (entry.status !== 'OFFERED') {
        throw new DomainError('INVALID_TRANSITION', 'This waitlist entry does not have an active offer');
      }

      if (entry.offer_expires_at !== null && nowMs > entry.offer_expires_at) {
        this.expireWaitlistOfferInternal(entry, nowMs);
        expiredOffer = true;
        return null;
      }

      this.db
        .prepare(
          `UPDATE waitlist_entries
           SET status = 'CLAIMED', offer_expires_at = NULL
           WHERE id = ? AND status = 'OFFERED'`
        )
        .run(entry.id);

      const bookingId = generateId('bkg');
      const bookingRef = generateBookingRef();
      const totalCents = multiplyCents(entry.price_cents, entry.qty);
      const holdExpiresAt = nowMs + this.holdDurationMs;

      this.db
        .prepare(
          `INSERT INTO bookings
           (id, booking_ref, event_id, tier_id, user_id, qty, unit_price_cents, total_cents, refund_cents, status, hold_expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'HELD', ?, ?)`
        )
        .run(
          bookingId,
          bookingRef,
          entry.event_id,
          entry.tier_id,
          user.id,
          entry.qty,
          entry.price_cents,
          totalCents,
          holdExpiresAt,
          nowMs
        );

      return this.getBookingByIdInternal(bookingId);
    });

    if (expiredOffer || !heldBooking) {
      throw new DomainError(
        'EXPIRED',
        'Waitlist offer expired and passed to the next person in queue'
      );
    }

    return heldBooking;
  }

  leaveOrDeclineWaitlist(user: UserSummary, waitlistId: string): { removed: boolean } {
    const nowMs = this.now();

    return this.runTransaction(() => {
      const entry = this.db
        .prepare('SELECT * FROM waitlist_entries WHERE id = ?')
        .get(waitlistId) as unknown as WaitlistRow | undefined;

      if (!entry) {
        throw new DomainError('NOT_FOUND', 'Waitlist entry not found');
      }
      if (entry.user_id !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only update your own waitlist entry');
      }
      if (entry.status !== 'WAITING' && entry.status !== 'OFFERED') {
        throw new DomainError('INVALID_TRANSITION', 'Waitlist entry is no longer active');
      }

      const wasOffered = entry.status === 'OFFERED';

      this.db
        .prepare(
          `UPDATE waitlist_entries
           SET status = 'CANCELLED', offer_expires_at = NULL
           WHERE id = ?`
        )
        .run(entry.id);

      if (wasOffered) {
        this.db
          .prepare('UPDATE ticket_tiers SET seats_sold = seats_sold - ? WHERE id = ?')
          .run(entry.qty, entry.tier_id);
        this.dispatchWaitlistOffersForTierInternal(entry.tier_id, nowMs);
      }

      return { removed: true };
    });
  }

  // ---------------------------------------------------------------------------
  // Expiry Sweeper (Controllable Clock)
  // ---------------------------------------------------------------------------

  sweepExpired(): { expiredHolds: number; expiredOffers: number } {
    const nowMs = this.now();
    return this.runTransaction(() => this.sweepExpiredInternal(nowMs));
  }

  private sweepExpiredInternal(nowMs: number): {
    expiredHolds: number;
    expiredOffers: number;
  } {
    const expiredHoldsRows = this.db
      .prepare(
        `SELECT * FROM bookings
         WHERE status = 'HELD' AND hold_expires_at IS NOT NULL AND hold_expires_at < ?`
      )
      .all(nowMs) as unknown as BookingRow[];

    for (const hold of expiredHoldsRows) {
      this.expireHoldInternal(hold, nowMs);
    }

    const expiredOfferRows = this.db
      .prepare(
        `SELECT * FROM waitlist_entries
         WHERE status = 'OFFERED' AND offer_expires_at IS NOT NULL AND offer_expires_at < ?
         ORDER BY offer_expires_at ASC`
      )
      .all(nowMs) as unknown as WaitlistRow[];

    for (const offer of expiredOfferRows) {
      this.expireWaitlistOfferInternal(offer, nowMs);
    }

    return {
      expiredHolds: expiredHoldsRows.length,
      expiredOffers: expiredOfferRows.length,
    };
  }

  private expireHoldInternal(hold: BookingRow, nowMs: number): void {
    const res = this.db
      .prepare(
        `UPDATE bookings
         SET status = 'EXPIRED', hold_expires_at = NULL
         WHERE id = ? AND status = 'HELD'`
      )
      .run(hold.id);

    if (res.changes === 1) {
      this.db
        .prepare('UPDATE ticket_tiers SET seats_sold = seats_sold - ? WHERE id = ?')
        .run(hold.qty, hold.tier_id);
      this.dispatchWaitlistOffersForTierInternal(hold.tier_id, nowMs);
    }
  }

  private expireWaitlistOfferInternal(offer: WaitlistRow, nowMs: number): void {
    const res = this.db
      .prepare(
        `UPDATE waitlist_entries
         SET status = 'EXPIRED', offer_expires_at = NULL
         WHERE id = ? AND status = 'OFFERED'`
      )
      .run(offer.id);

    if (res.changes === 1) {
      this.db
        .prepare('UPDATE ticket_tiers SET seats_sold = seats_sold - ? WHERE id = ?')
        .run(offer.qty, offer.tier_id);
      this.dispatchWaitlistOffersForTierInternal(offer.tier_id, nowMs);
    }
  }

  private dispatchWaitlistOffersForTierInternal(tierId: string, nowMs: number): void {
    const tier = this.db
      .prepare('SELECT id, capacity, seats_sold FROM ticket_tiers WHERE id = ?')
      .get(tierId) as { id: string; capacity: number; seats_sold: number } | undefined;

    if (!tier) {
      return;
    }

    let available = tier.capacity - tier.seats_sold;
    if (available <= 0) {
      return;
    }

    const candidates = this.db
      .prepare(
        `SELECT id, qty FROM waitlist_entries
         WHERE tier_id = ? AND status = 'WAITING'
         ORDER BY created_at ASC, rowid ASC`
      )
      .all(tierId) as Array<{ id: string; qty: number }>;

    const offerExpiresAt = nowMs + this.waitlistOfferDurationMs;

    for (const candidate of candidates) {
      if (available <= 0) {
        break;
      }
      if (candidate.qty <= available) {
        const reserveRes = this.db
          .prepare(
            `UPDATE ticket_tiers
             SET seats_sold = seats_sold + ?
             WHERE id = ? AND (capacity - seats_sold) >= ?`
          )
          .run(candidate.qty, tierId, candidate.qty);

        if (reserveRes.changes === 1) {
          this.db
            .prepare(
              `UPDATE waitlist_entries
               SET status = 'OFFERED', offer_expires_at = ?
               WHERE id = ? AND status = 'WAITING'`
            )
            .run(offerExpiresAt, candidate.id);
          available -= candidate.qty;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Queries & Check-In
  // ---------------------------------------------------------------------------

  listUserBookings(userId: string): BookingDto[] {
    this.sweepExpired();
    const rows = this.db
      .prepare(
        `SELECT b.*, e.title AS event_title, e.venue AS event_venue, e.city AS event_city,
                e.starts_at AS event_starts_at, t.name AS tier_name,
                u.name AS attendee_name, u.email AS attendee_email
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         JOIN ticket_tiers t ON t.id = b.tier_id
         JOIN users u ON u.id = b.user_id
         WHERE b.user_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(userId) as unknown as BookingRow[];

    const nowMs = this.now();
    return rows.map((row) => this.mapBookingRow(row, nowMs));
  }

  listUserWaitlist(userId: string): WaitlistEntryDto[] {
    this.sweepExpired();
    const rows = this.db
      .prepare(
        `SELECT w.*, e.title AS event_title, e.starts_at AS event_starts_at,
                t.name AS tier_name, t.price_cents AS tier_price_cents,
                u.name AS attendee_name, u.email AS attendee_email
         FROM waitlist_entries w
         JOIN events e ON e.id = w.event_id
         JOIN ticket_tiers t ON t.id = w.tier_id
         JOIN users u ON u.id = w.user_id
         WHERE w.user_id = ?
         ORDER BY w.created_at DESC`
      )
      .all(userId) as unknown as WaitlistRow[];

    return rows.map((row) => this.mapWaitlistRow(row));
  }

  listOrganizerEventBookings(organizer: UserSummary, eventId: string): {
    bookings: BookingDto[];
    waitlist: WaitlistEntryDto[];
  } {
    if (organizer.role !== 'ORGANIZER') {
      throw new DomainError('FORBIDDEN', 'Only organizers can inspect event bookings');
    }
    this.sweepExpired();

    const event = this.db
      .prepare('SELECT id, organizer_id FROM events WHERE id = ?')
      .get(eventId) as { id: string; organizer_id: string } | undefined;

    if (!event) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }
    if (event.organizer_id !== organizer.id) {
      throw new DomainError('FORBIDDEN', 'You can only view bookings for your own events');
    }

    const bookingRows = this.db
      .prepare(
        `SELECT b.*, e.title AS event_title, e.venue AS event_venue, e.city AS event_city,
                e.starts_at AS event_starts_at, t.name AS tier_name,
                u.name AS attendee_name, u.email AS attendee_email
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         JOIN ticket_tiers t ON t.id = b.tier_id
         JOIN users u ON u.id = b.user_id
         WHERE b.event_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(eventId) as unknown as BookingRow[];

    const waitlistRows = this.db
      .prepare(
        `SELECT w.*, e.title AS event_title, e.starts_at AS event_starts_at,
                t.name AS tier_name, t.price_cents AS tier_price_cents,
                u.name AS attendee_name, u.email AS attendee_email
         FROM waitlist_entries w
         JOIN events e ON e.id = w.event_id
         JOIN ticket_tiers t ON t.id = w.tier_id
         JOIN users u ON u.id = w.user_id
         WHERE w.event_id = ? AND w.status IN ('WAITING', 'OFFERED')
         ORDER BY w.created_at ASC`
      )
      .all(eventId) as unknown as WaitlistRow[];

    const nowMs = this.now();
    return {
      bookings: bookingRows.map((row) => this.mapBookingRow(row, nowMs)),
      waitlist: waitlistRows.map((row) => this.mapWaitlistRow(row)),
    };
  }

  listStaffEventRoster(staff: UserSummary, eventId: string): BookingDto[] {
    if (staff.role !== 'STAFF') {
      throw new DomainError('FORBIDDEN', 'Only assigned staff can view the door roster');
    }
    this.assertStaffAssigned(staff.id, eventId);
    this.sweepExpired();

    const rows = this.db
      .prepare(
        `SELECT b.*, e.title AS event_title, e.venue AS event_venue, e.city AS event_city,
                e.starts_at AS event_starts_at, t.name AS tier_name,
                u.name AS attendee_name, u.email AS attendee_email
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         JOIN ticket_tiers t ON t.id = b.tier_id
         JOIN users u ON u.id = b.user_id
         WHERE b.event_id = ? AND b.status IN ('CONFIRMED', 'CHECKED_IN')
         ORDER BY u.name ASC`
      )
      .all(eventId) as unknown as BookingRow[];

    const nowMs = this.now();
    return rows.map((row) => this.mapBookingRow(row, nowMs));
  }

  checkInQrTicket(
    staff: UserSummary,
    input: { eventId: string; qrToken: string }
  ): CheckInResultDto {
    if (staff.role !== 'STAFF') {
      throw new DomainError('FORBIDDEN', 'Only staff members can check in tickets');
    }
    if (!input.eventId || !input.qrToken?.trim()) {
      throw new DomainError('VALIDATION_ERROR', 'Event and QR token are required');
    }

    this.assertStaffAssigned(staff.id, input.eventId);

    const payload = verifyTicketToken(input.qrToken, this.qrSecret);
    if (payload.eventId !== input.eventId) {
      throw new DomainError('FORBIDDEN', 'This ticket pass belongs to a different event');
    }

    const nowMs = this.now();

    return this.runTransaction(() => {
      const booking = this.db
        .prepare(
          `SELECT b.*, e.title AS event_title, e.venue AS event_venue, e.city AS event_city,
                  e.starts_at AS event_starts_at, t.name AS tier_name,
                  u.name AS attendee_name, u.email AS attendee_email
           FROM bookings b
           JOIN events e ON e.id = b.event_id
           JOIN ticket_tiers t ON t.id = b.tier_id
           JOIN users u ON u.id = b.user_id
           WHERE b.booking_ref = ? AND b.event_id = ?`
        )
        .get(payload.ref, input.eventId) as unknown as BookingRow | undefined;

      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Ticket booking record not found');
      }
      if (booking.status === 'CHECKED_IN') {
        throw new DomainError('ALREADY_CHECKED_IN', 'Ticket has already been scanned at the door', {
          checkedInAt: booking.checked_in_at ? new Date(booking.checked_in_at).toISOString() : null,
        });
      }
      if (booking.status !== 'CONFIRMED') {
        throw new DomainError(
          'INVALID_TRANSITION',
          `Cannot check in a ticket with status ${booking.status}`
        );
      }

      assertValidBookingTransition(booking.status, 'CHECKED_IN');

      const res = this.db
        .prepare(
          `UPDATE bookings
           SET status = 'CHECKED_IN', checked_in_at = ?
           WHERE id = ? AND status = 'CONFIRMED'`
        )
        .run(nowMs, booking.id);

      if (res.changes !== 1) {
        throw new DomainError('ALREADY_CHECKED_IN', 'Ticket was already scanned concurrently');
      }

      return {
        valid: true,
        bookingRef: booking.booking_ref,
        attendeeName: booking.attendee_name,
        tierName: booking.tier_name,
        qty: booking.qty,
        checkedInAt: new Date(nowMs).toISOString(),
        eventTitle: booking.event_title,
      };
    });
  }

  private assertStaffAssigned(staffUserId: string, eventId: string): void {
    const assigned = this.db
      .prepare('SELECT 1 FROM event_staff WHERE event_id = ? AND user_id = ?')
      .get(eventId, staffUserId);
    if (!assigned) {
      throw new DomainError(
        'FORBIDDEN',
        'You are not assigned to staff this event'
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Hydration Helpers
  // ---------------------------------------------------------------------------

  private hydrateEvent(row: EventRow, includeStaffEmails: boolean): EventDto {
    const tierRows = this.db
      .prepare(
        `SELECT t.*,
                (SELECT COUNT(*) FROM waitlist_entries w
                 WHERE w.tier_id = t.id AND w.status IN ('WAITING', 'OFFERED')) AS waitlist_count
         FROM ticket_tiers t
         WHERE t.event_id = ?
         ORDER BY t.price_cents ASC`
      )
      .all(row.id) as unknown as TierRow[];

    const tiers: TicketTierDto[] = tierRows.map((t) => ({
      id: t.id,
      eventId: t.event_id,
      name: t.name,
      priceCents: t.price_cents,
      capacity: t.capacity,
      seatsSold: t.seats_sold,
      seatsRemaining: Math.max(0, t.capacity - t.seats_sold),
      waitlistCount: t.waitlist_count,
    }));

    const minPriceCents =
      tiers.length > 0 ? Math.min(...tiers.map((t) => t.priceCents)) : 0;
    const seatsRemaining = tiers.reduce((sum, t) => sum + t.seatsRemaining, 0);
    const totalCapacity = tiers.reduce((sum, t) => sum + t.capacity, 0);

    let assignedStaffEmails: string[] | undefined;
    if (includeStaffEmails) {
      const staffRows = this.db
        .prepare(
          `SELECT u.email FROM event_staff es
           JOIN users u ON u.id = es.user_id
           WHERE es.event_id = ?
           ORDER BY u.email ASC`
        )
        .all(row.id) as Array<{ email: string }>;
      assignedStaffEmails = staffRows.map((s) => s.email);
    }

    return {
      id: row.id,
      organizerId: row.organizer_id,
      organizerName: row.organizer_name,
      title: row.title,
      subtitle: row.subtitle,
      description: row.description,
      category: row.category,
      venue: row.venue,
      city: row.city,
      startsAt: new Date(row.starts_at).toISOString(),
      imageUrl: row.image_url,
      published: row.published === 1,
      tiers,
      minPriceCents,
      seatsRemaining,
      totalCapacity,
      assignedStaffEmails,
    };
  }

  private getBookingByIdInternal(bookingId: string): BookingDto {
    const row = this.db
      .prepare(
        `SELECT b.*, e.title AS event_title, e.venue AS event_venue, e.city AS event_city,
                e.starts_at AS event_starts_at, t.name AS tier_name,
                u.name AS attendee_name, u.email AS attendee_email
         FROM bookings b
         JOIN events e ON e.id = b.event_id
         JOIN ticket_tiers t ON t.id = b.tier_id
         JOIN users u ON u.id = b.user_id
         WHERE b.id = ?`
      )
      .get(bookingId) as unknown as BookingRow;
    return this.mapBookingRow(row, this.now());
  }

  private getWaitlistEntryByIdInternal(entryId: string): WaitlistEntryDto {
    const row = this.db
      .prepare(
        `SELECT w.*, e.title AS event_title, e.starts_at AS event_starts_at,
                t.name AS tier_name, t.price_cents AS tier_price_cents,
                u.name AS attendee_name, u.email AS attendee_email
         FROM waitlist_entries w
         JOIN events e ON e.id = w.event_id
         JOIN ticket_tiers t ON t.id = w.tier_id
         JOIN users u ON u.id = w.user_id
         WHERE w.id = ?`
      )
      .get(entryId) as unknown as WaitlistRow;
    return this.mapWaitlistRow(row);
  }

  private mapBookingRow(row: BookingRow, nowMs: number): BookingDto {
    const refundQuote =
      row.status === 'CONFIRMED'
        ? calculateRefund({
            totalCents: row.total_cents,
            eventStartsAtMs: row.event_starts_at,
            cancelledAtMs: nowMs,
          })
        : undefined;

    return {
      id: row.id,
      bookingRef: row.booking_ref,
      eventId: row.event_id,
      eventTitle: row.event_title,
      eventVenue: row.event_venue,
      eventCity: row.event_city,
      eventStartsAt: new Date(row.event_starts_at).toISOString(),
      tierId: row.tier_id,
      tierName: row.tier_name,
      userId: row.user_id,
      attendeeName: row.attendee_name,
      attendeeEmail: row.attendee_email,
      qty: row.qty,
      unitPriceCents: row.unit_price_cents,
      totalCents: row.total_cents,
      refundCents: row.refund_cents,
      status: row.status,
      holdExpiresAt: row.hold_expires_at ? new Date(row.hold_expires_at).toISOString() : null,
      confirmedAt: row.confirmed_at ? new Date(row.confirmed_at).toISOString() : null,
      cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
      checkedInAt: row.checked_in_at ? new Date(row.checked_in_at).toISOString() : null,
      qrToken: row.qr_token,
      createdAt: new Date(row.created_at).toISOString(),
      refundQuote,
    };
  }

  private mapWaitlistRow(row: WaitlistRow): WaitlistEntryDto {
    let position = 0;
    if (row.status === 'WAITING') {
      const ahead = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM waitlist_entries
           WHERE tier_id = ? AND status = 'WAITING' AND created_at <= ?`
        )
        .get(row.tier_id, row.created_at) as { cnt: number };
      position = ahead.cnt;
    }

    return {
      id: row.id,
      eventId: row.event_id,
      eventTitle: row.event_title,
      eventStartsAt: new Date(row.event_starts_at).toISOString(),
      tierId: row.tier_id,
      tierName: row.tier_name,
      tierPriceCents: row.tier_price_cents,
      userId: row.user_id,
      attendeeName: row.attendee_name,
      attendeeEmail: row.attendee_email,
      qty: row.qty,
      status: row.status,
      position,
      offerExpiresAt: row.offer_expires_at ? new Date(row.offer_expires_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }
}
