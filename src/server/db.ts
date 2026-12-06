import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('ATTENDEE', 'ORGANIZER', 'STAFF')),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      venue TEXT NOT NULL,
      city TEXT NOT NULL,
      starts_at INTEGER NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_tiers (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      capacity INTEGER NOT NULL CHECK (capacity > 0),
      seats_sold INTEGER NOT NULL DEFAULT 0 CHECK (seats_sold >= 0 AND seats_sold <= capacity)
    );

    CREATE TABLE IF NOT EXISTS event_staff (
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      booking_ref TEXT NOT NULL UNIQUE,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      tier_id TEXT NOT NULL REFERENCES ticket_tiers(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      qty INTEGER NOT NULL CHECK (qty > 0),
      unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
      total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
      refund_cents INTEGER NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
      status TEXT NOT NULL CHECK (status IN ('HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'CHECKED_IN')),
      hold_expires_at INTEGER,
      confirmed_at INTEGER,
      cancelled_at INTEGER,
      checked_in_at INTEGER,
      qr_token TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS waitlist_entries (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      tier_id TEXT NOT NULL REFERENCES ticket_tiers(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      qty INTEGER NOT NULL CHECK (qty > 0),
      status TEXT NOT NULL CHECK (status IN ('WAITING', 'OFFERED', 'CLAIMED', 'EXPIRED', 'CANCELLED')),
      offer_expires_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_published_starts ON events(published, starts_at);
    CREATE INDEX IF NOT EXISTS idx_tiers_event ON ticket_tiers(event_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_bookings_event ON bookings(event_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_bookings_hold ON bookings(status, hold_expires_at);
    CREATE INDEX IF NOT EXISTS idx_waitlist_tier_fifo ON waitlist_entries(tier_id, status, created_at);
  `);

  return db;
}
