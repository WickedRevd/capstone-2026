import { signTicketPayload } from '../domain/qrSigning.ts';
import { hashPassword } from './auth.ts';
import type { TicketingService } from './ticketingService.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function seedInitialData(service: TicketingService, qrSecret: string): void {
  const { db } = service;
  const userCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount > 0) {
    return;
  }

  const now = service.now();
  const demoHash = hashPassword('StagepassDemo!1');

  const organizerId = 'usr_org_maya';
  const adaId = 'usr_att_ada';
  const bayoId = 'usr_att_bayo';
  const staffId = 'usr_stf_sam';

  const insertUser = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertUser.run(organizerId, 'Maya Lin', 'maya@stagepass.demo', demoHash, 'ORGANIZER', now);
  insertUser.run(adaId, 'Ada Okafor', 'ada@stagepass.demo', demoHash, 'ATTENDEE', now);
  insertUser.run(bayoId, 'Bayo Adeyemi', 'bayo@stagepass.demo', demoHash, 'ATTENDEE', now);
  insertUser.run(staffId, 'Samira Patel', 'sam@stagepass.demo', demoHash, 'STAFF', now);

  const insertEvent = db.prepare(
    `INSERT INTO events
     (id, organizer_id, title, subtitle, description, category, venue, city, starts_at, image_url, published, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );
  const insertTier = db.prepare(
    `INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, seats_sold)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertStaff = db.prepare(
    'INSERT INTO event_staff (event_id, user_id) VALUES (?, ?)'
  );

  // 1. Flagship Concert Hall Event (14 days out -> 100% refund tier)
  insertEvent.run(
    'evt_timber_hall',
    organizerId,
    'Nocturne at the Timber Hall',
    'Chamber strings & contemporary brass in acoustic resonance',
    'An unamplified evening programme featuring 38 musicians performing works by Glass, Richter, and Eastman inside the cedar-ribbed main auditorium.',
    'Music',
    'Timber Concert Hall',
    'Berlin',
    now + 14 * DAY_MS,
    '/src/assets/images/hero_concert_hall_1796471322188.jpg',
    now
  );
  insertTier.run('tier_timber_orch', 'evt_timber_hall', 'Orchestra Stall', 12000, 40, 34);
  insertTier.run('tier_timber_balc', 'evt_timber_hall', 'Balcony Tier', 6500, 60, 18);
  insertStaff.run('evt_timber_hall', staffId);

  // 2. Intimate Jazz Quartet (5 days out -> 50% refund tier, Front Table SOLD OUT for Waitlist demo, Bar Standing 1 seat left)
  insertEvent.run(
    'evt_blue_atelier',
    organizerId,
    'Blue Note Atelier: Quartet Live',
    'Late-night acoustic quartet & vinyl listening session',
    'Two uninterrupted sets from the Henrik Lind Quartet in a 32-seat timber room. Doors open 45 minutes prior to downbeat.',
    'Music',
    'Atelier Room 4',
    'Chicago',
    now + 5 * DAY_MS,
    '/src/assets/images/event_jazz_atelier_1796471322462.jpg',
    now
  );
  insertTier.run('tier_jazz_table', 'evt_blue_atelier', 'Front Table', 8500, 12, 12);
  insertTier.run('tier_jazz_bar', 'evt_blue_atelier', 'Bar Standing', 4200, 20, 19);
  insertStaff.run('evt_blue_atelier', staffId);

  // 3. Architecture & Design Symposium (21 days out -> 100% refund tier)
  insertEvent.run(
    'evt_form_symposium',
    organizerId,
    'Form & Structure Design Symposium',
    'Full-day lectures on civic timber, material craft, and systems',
    'Eight keynote speakers across architecture, industrial hardware, and typography share working prototypes and field notes.',
    'Design',
    'Kunsthalle Auditorium',
    'Zurich',
    now + 21 * DAY_MS,
    '/src/assets/images/event_design_symposium_1796471323311.jpg',
    now
  );
  insertTier.run('tier_symp_full', 'evt_form_symposium', 'Full-Day Pass', 19000, 80, 45);
  insertTier.run('tier_symp_studio', 'evt_form_symposium', 'Studio & Student', 7500, 30, 29);
  insertStaff.run('evt_form_symposium', staffId);

  // 4. Long Table Supper Club (36 hours out -> 25% refund tier)
  insertEvent.run(
    'evt_long_table',
    organizerId,
    'Long Table: Autumn Harvest Supper',
    'Five-course wood-fired tasting menu at one communal table',
    'A single-seating seasonal dinner prepared with coastal growers and fermented pairings inside the brick foundry gallery.',
    'Culinary',
    'Foundry Brick Gallery',
    'Copenhagen',
    now + 36 * HOUR_MS,
    '/src/assets/images/event_culinary_tasting_1796471323686.jpg',
    now
  );
  insertTier.run('tier_supper_chef', 'evt_long_table', 'Chef Counter', 14500, 16, 14);
  insertTier.run('tier_supper_comm', 'evt_long_table', 'Communal Table', 11000, 24, 18);

  // 5. Spatial Sound & Light Exhibition (10 days out -> 100% refund tier, Walkthrough sold out)
  insertEvent.run(
    'evt_monolith_sound',
    organizerId,
    'Monolith: Spatial Sound Pavilion',
    '32-channel directional audio & architectural light study',
    'An after-hours walkthrough of the concrete atrium transformed by kinetic light shafts and generative sub-bass compositions.',
    'Exhibition',
    'Turbine Concrete Wing',
    'London',
    now + 10 * DAY_MS,
    '/src/assets/images/event_electronic_pavilion_1796471323300.jpg',
    now
  );
  insertTier.run('tier_mono_entry', 'evt_monolith_sound', 'Late Evening Entry', 5500, 50, 22);
  insertTier.run('tier_mono_walk', 'evt_monolith_sound', 'Artist Walkthrough', 9500, 15, 15);

  // Seed 1 confirmed booking for Ada so Attendee Tickets & Staff Door Scanner work immediately
  const adaQr = signTicketPayload(
    {
      v: 1,
      ref: 'BK-ADA101',
      eventId: 'evt_timber_hall',
      tierId: 'tier_timber_orch',
      qty: 2,
      issuedAt: now - 3600_000,
    },
    qrSecret
  );

  db.prepare(
    `INSERT INTO bookings
     (id, booking_ref, event_id, tier_id, user_id, qty, unit_price_cents, total_cents, refund_cents, status, confirmed_at, qr_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'CONFIRMED', ?, ?, ?)`
  ).run(
    'bkg_seed_ada',
    'BK-ADA101',
    'evt_timber_hall',
    'tier_timber_orch',
    adaId,
    2,
    12000,
    24000,
    now - 3600_000,
    adaQr,
    now - 3600_000
  );

  // Seed 1 confirmed booking for Ada on Blue Note Atelier (Front Table) so cancelling it immediately triggers waitlist offer to Bayo!
  const adaJazzQr = signTicketPayload(
    {
      v: 1,
      ref: 'BK-JAZZ09',
      eventId: 'evt_blue_atelier',
      tierId: 'tier_jazz_table',
      qty: 1,
      issuedAt: now - 7200_000,
    },
    qrSecret
  );
  db.prepare(
    `INSERT INTO bookings
     (id, booking_ref, event_id, tier_id, user_id, qty, unit_price_cents, total_cents, refund_cents, status, confirmed_at, qr_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'CONFIRMED', ?, ?, ?)`
  ).run(
    'bkg_seed_ada_jazz',
    'BK-JAZZ09',
    'evt_blue_atelier',
    'tier_jazz_table',
    adaId,
    1,
    8500,
    8500,
    now - 7200_000,
    adaJazzQr,
    now - 7200_000
  );

  // Seed Bayo at position #1 in the Front Table waitlist
  db.prepare(
    `INSERT INTO waitlist_entries
     (id, event_id, tier_id, user_id, qty, status, offer_expires_at, created_at)
     VALUES (?, ?, ?, ?, 1, 'WAITING', NULL, ?)`
  ).run('wl_seed_bayo', 'evt_blue_atelier', 'tier_jazz_table', bayoId, now - 1800_000);
}
