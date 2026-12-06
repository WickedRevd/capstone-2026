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

  // 1. GIG AND BITES RESOURCES AI BOOTCAMP at ICT College of Education, Katsina-Ala (4 days out -> 50% refund tier)
  insertEvent.run(
    'evt_gig_ai_bootcamp',
    organizerId,
    'GIG AND BITES RESOURCES AI BOOTCAMP',
    'Hands-on applied AI, Python & LLM engineering intensive',
    'Practical three-day bootcamp covering prompt engineering, model APIs, vector search, and production deployment for students and builders across Benue State.',
    'Tech',
    'ICT College of Education, Katsina-Ala',
    'Katsina-Ala',
    now + 4 * DAY_MS,
    '/src/assets/images/event_tech_bootcamp_1796582527804.jpg',
    now
  );
  insertTier.run('tier_gig_student', 'evt_gig_ai_bootcamp', 'Bootcamp Student Pass', 500000, 120, 74);
  insertTier.run('tier_gig_lab', 'evt_gig_ai_bootcamp', 'Pro Developer Lab', 1200000, 40, 39);
  insertStaff.run('evt_gig_ai_bootcamp', staffId);

  // 2. Lagos AI & Product Engineering Summit at THE MONARCH EVENT CENTER (18 days out -> 100% refund tier)
  insertEvent.run(
    'evt_monarch_tech',
    organizerId,
    'Lagos AI & Product Engineering Summit',
    'Keynotes, live system architecture & fintech infrastructure talks',
    'Nigeria’s flagship engineering gathering convening founders, distributed systems architects, and product teams inside the grand auditorium at Lekki.',
    'Tech',
    'THE MONARCH EVENT CENTER',
    'Lagos',
    now + 18 * DAY_MS,
    '/src/assets/images/hero_concert_hall_1796471322188.jpg',
    now
  );
  insertTier.run('tier_monarch_main', 'evt_monarch_tech', 'Main Auditorium', 4500000, 150, 92);
  insertTier.run('tier_monarch_exec', 'evt_monarch_tech', 'Executive Lounge', 8500000, 30, 14);
  insertStaff.run('evt_monarch_tech', staffId);

  // 3. Abuja Cloud & Civic Tech Conference at Chida Event Centre (12 days out -> 100% refund tier)
  insertEvent.run(
    'evt_chida_cloud',
    organizerId,
    'Abuja Cloud & Civic Tech Conference',
    'Scalable digital public infrastructure, data & DevSecOps',
    'Eight technical sessions led by cloud engineers, security leads, and civic tech builders from across Nigeria.',
    'Tech',
    'Chida Event Centre',
    'Abuja',
    now + 12 * DAY_MS,
    '/src/assets/images/event_design_symposium_1796471323311.jpg',
    now
  );
  insertTier.run('tier_chida_full', 'evt_chida_cloud', 'Conference Pass', 3500000, 90, 51);
  insertTier.run('tier_chida_studio', 'evt_chida_cloud', 'Student & Indie Builder', 1500000, 35, 34);
  insertStaff.run('evt_chida_cloud', staffId);

  // 4. Benue Builders & DevFest Mixer at Los Angeles Event Center & Mall (8 days out -> 100% refund tier, VIP sold out)
  insertEvent.run(
    'evt_makurdi_devfest',
    organizerId,
    'Benue Builders & DevFest Night',
    'Software demos, spatial hardware showcase & founder lightning talks',
    'An evening showcase of startups, open-source tooling, and interactive audio-visual demos hosted in Makurdi.',
    'Tech',
    'Los Angeles Event Center & Mall',
    'Makurdi',
    now + 8 * DAY_MS,
    '/src/assets/images/event_electronic_pavilion_1796471323300.jpg',
    now
  );
  insertTier.run('tier_makurdi_gen', 'evt_makurdi_devfest', 'Builder Entry', 1000000, 80, 46);
  insertTier.run('tier_makurdi_vip', 'evt_makurdi_devfest', 'VIP Founder Table', 2500000, 15, 15);
  insertStaff.run('evt_makurdi_devfest', staffId);

  // 5. Intimate Afro-Jazz Quartet in Victoria Island, Lagos (5 days out -> 50% refund tier, Front Table SOLD OUT for Waitlist demo)
  insertEvent.run(
    'evt_vi_jazz_atelier',
    organizerId,
    'Victoria Island Jazz Atelier: Quartet Live',
    'Late-night Afro-jazz quartet & vinyl listening session',
    'Two uninterrupted acoustic sets celebrating highlife jazz brass and upright bass improvisations at Terra Kulture. Doors open 45 minutes prior to downbeat.',
    'Music',
    'Terra Kulture Stage, Victoria Island',
    'Lagos',
    now + 5 * DAY_MS,
    '/src/assets/images/event_jazz_atelier_1796471322462.jpg',
    now
  );
  insertTier.run('tier_jazz_table', 'evt_vi_jazz_atelier', 'Front Table', 1800000, 12, 12);
  insertTier.run('tier_jazz_bar', 'evt_vi_jazz_atelier', 'Bar Standing', 850000, 20, 19);
  insertStaff.run('evt_vi_jazz_atelier', staffId);

  // 6. Long Table Nigerian Harvest Supper in Ikoyi, Lagos (36 hours out -> 25% refund tier)
  insertEvent.run(
    'evt_palm_ember',
    organizerId,
    'Long Table: Palm & Ember Harvest Supper',
    'Five-course wood-fired Nigerian tasting menu at one communal table',
    'A single-seating seasonal dinner pairing Benue yams, smoked catfish, and hibiscus reductions inside the Ikoyi brick courtyard.',
    'Culinary',
    'Alara Courtyard, Ikoyi',
    'Lagos',
    now + 36 * HOUR_MS,
    '/src/assets/images/event_culinary_tasting_1796471323686.jpg',
    now
  );
  insertTier.run('tier_supper_chef', 'evt_palm_ember', 'Chef Counter', 4500000, 16, 14);
  insertTier.run('tier_supper_comm', 'evt_palm_ember', 'Communal Table', 3200000, 24, 18);

  // Seed 1 confirmed booking for Ada on GIG AND BITES RESOURCES AI BOOTCAMP
  const adaQr = signTicketPayload(
    {
      v: 1,
      ref: 'BK-ADA101',
      eventId: 'evt_gig_ai_bootcamp',
      tierId: 'tier_gig_student',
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
    'evt_gig_ai_bootcamp',
    'tier_gig_student',
    adaId,
    2,
    500000,
    1000000,
    now - 3600_000,
    adaQr,
    now - 3600_000
  );

  // Seed 1 confirmed booking for Ada on VI Jazz Atelier (Front Table) so cancelling it immediately triggers waitlist offer to Bayo
  const adaJazzQr = signTicketPayload(
    {
      v: 1,
      ref: 'BK-JAZZ09',
      eventId: 'evt_vi_jazz_atelier',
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
    'evt_vi_jazz_atelier',
    'tier_jazz_table',
    adaId,
    1,
    1800000,
    1800000,
    now - 7200_000,
    adaJazzQr,
    now - 7200_000
  );

  // Seed Bayo at position #1 in the Front Table waitlist
  db.prepare(
    `INSERT INTO waitlist_entries
     (id, event_id, tier_id, user_id, qty, status, offer_expires_at, created_at)
     VALUES (?, ?, ?, ?, 1, 'WAITING', NULL, ?)`
  ).run('wl_seed_bayo', 'evt_vi_jazz_atelier', 'tier_jazz_table', bayoId, now - 1800_000);
}
