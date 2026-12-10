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

  const insertUser = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );

  // All 20 DSA Group 40 Project members
  const organizerId = 'usr_org_akura';
  const staffAbigailId = 'usr_stf_abigail';
  const staffBemegbunamId = 'usr_stf_bemegbunam';

  const attendees = [
    { id: 'usr_att_blossom', name: 'Blossom', email: 'blossom@dsa40.demo' },
    { id: 'usr_att_chidiebere', name: 'Chidiebere Nwachukwu', email: 'chidiebere@dsa40.demo' },
    { id: 'usr_att_chukwufunaya', name: 'Chukwufunaya Okpah', email: 'chukwufunaya@dsa40.demo' },
    { id: 'usr_att_david', name: 'davidjolayemi9', email: 'davidjolayemi9@dsa40.demo' },
    { id: 'usr_att_diyaolu', name: 'Diyaolu Ayobola', email: 'diyaolu@dsa40.demo' },
    { id: 'usr_att_eniola', name: 'Eniola okutubo', email: 'eniola@dsa40.demo' },
    { id: 'usr_att_flahm', name: 'flahm ita', email: 'flahmita@dsa40.demo' },
    { id: 'usr_att_gbenga', name: 'Gbenga Ayobami', email: 'gbenga@dsa40.demo' },
    { id: 'usr_att_hunge', name: 'Hunge Peter Mawunami', email: 'hunge@dsa40.demo' },
    { id: 'usr_att_jerry', name: 'Jerry Akinyemi', email: 'jerry@dsa40.demo' },
    { id: 'usr_att_jonathan', name: 'Jonathan Olowoaro', email: 'jonathan@dsa40.demo' },
    { id: 'usr_att_oyewole', name: 'Oyewole Ayodele', email: 'oyewole@dsa40.demo' },
    { id: 'usr_att_pomaline', name: 'Pomaline David Damilola', email: 'pomaline@dsa40.demo' },
    { id: 'usr_att_ridwan', name: 'Ridwan Abidemi', email: 'ridwan@dsa40.demo' },
    { id: 'usr_att_veronica', name: 'Veronica Eniitan Famuagun', email: 'veronica@dsa40.demo' },
    { id: 'usr_att_victor', name: 'Victor Akpan', email: 'victor@dsa40.demo' },
    { id: 'usr_att_winner', name: 'Winner Oboh', email: 'winner@dsa40.demo' },
  ];

  insertUser.run(organizerId, 'AKURA BEMGBA JAMES', 'akura@dsa40.demo', demoHash, 'ORGANIZER', now);
  insertUser.run(staffAbigailId, 'Abigail Adebayo', 'abigail@dsa40.demo', demoHash, 'STAFF', now);
  insertUser.run(staffBemegbunamId, 'Bemegbunam Ifeanyi Emmanuel', 'bemegbunam@dsa40.demo', demoHash, 'STAFF', now);

  for (const att of attendees) {
    insertUser.run(att.id, att.name, att.email, demoHash, 'ATTENDEE', now);
  }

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
  insertStaff.run('evt_gig_ai_bootcamp', staffAbigailId);
  insertStaff.run('evt_gig_ai_bootcamp', staffBemegbunamId);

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
  insertStaff.run('evt_monarch_tech', staffAbigailId);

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
  insertStaff.run('evt_chida_cloud', staffAbigailId);
  insertStaff.run('evt_chida_cloud', staffBemegbunamId);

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
  insertStaff.run('evt_makurdi_devfest', staffAbigailId);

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
  insertStaff.run('evt_vi_jazz_atelier', staffAbigailId);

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

  // Seed confirmed bookings across all group members so Organizer Studio & Staff Door Check-In feature every member
  const insertBooking = db.prepare(
    `INSERT INTO bookings
     (id, booking_ref, event_id, tier_id, user_id, qty, unit_price_cents, total_cents, refund_cents, status, confirmed_at, qr_token, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'CONFIRMED', ?, ?, ?)`
  );

  const seededRoster: Array<{
    id: string;
    ref: string;
    eventId: string;
    tierId: string;
    userId: string;
    qty: number;
    unitPriceCents: number;
    offsetMs: number;
  }> = [
    { id: 'bkg_seed_01', ref: 'BK-BLS101', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_student', userId: 'usr_att_blossom', qty: 2, unitPriceCents: 500000, offsetMs: 3600_000 },
    { id: 'bkg_seed_02', ref: 'BK-CHK102', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_student', userId: 'usr_att_chukwufunaya', qty: 1, unitPriceCents: 500000, offsetMs: 3500_000 },
    { id: 'bkg_seed_03', ref: 'BK-DAV103', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_lab', userId: 'usr_att_david', qty: 1, unitPriceCents: 1200000, offsetMs: 3400_000 },
    { id: 'bkg_seed_04', ref: 'BK-DIY104', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_student', userId: 'usr_att_diyaolu', qty: 2, unitPriceCents: 500000, offsetMs: 3300_000 },
    { id: 'bkg_seed_05', ref: 'BK-ENI105', eventId: 'evt_monarch_tech', tierId: 'tier_monarch_main', userId: 'usr_att_eniola', qty: 1, unitPriceCents: 4500000, offsetMs: 3200_000 },
    { id: 'bkg_seed_06', ref: 'BK-FLH106', eventId: 'evt_monarch_tech', tierId: 'tier_monarch_exec', userId: 'usr_att_flahm', qty: 1, unitPriceCents: 8500000, offsetMs: 3100_000 },
    { id: 'bkg_seed_07', ref: 'BK-GBG107', eventId: 'evt_chida_cloud', tierId: 'tier_chida_full', userId: 'usr_att_gbenga', qty: 2, unitPriceCents: 3500000, offsetMs: 3000_000 },
    { id: 'bkg_seed_08', ref: 'BK-HNG108', eventId: 'evt_chida_cloud', tierId: 'tier_chida_studio', userId: 'usr_att_hunge', qty: 1, unitPriceCents: 1500000, offsetMs: 2900_000 },
    { id: 'bkg_seed_09', ref: 'BK-JRY109', eventId: 'evt_makurdi_devfest', tierId: 'tier_makurdi_gen', userId: 'usr_att_jerry', qty: 2, unitPriceCents: 1000000, offsetMs: 2800_000 },
    { id: 'bkg_seed_10', ref: 'BK-JON110', eventId: 'evt_makurdi_devfest', tierId: 'tier_makurdi_vip', userId: 'usr_att_jonathan', qty: 1, unitPriceCents: 2500000, offsetMs: 2700_000 },
    { id: 'bkg_seed_11', ref: 'BK-OYW111', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_student', userId: 'usr_att_oyewole', qty: 1, unitPriceCents: 500000, offsetMs: 2600_000 },
    { id: 'bkg_seed_12', ref: 'BK-PML112', eventId: 'evt_chida_cloud', tierId: 'tier_chida_full', userId: 'usr_att_pomaline', qty: 1, unitPriceCents: 3500000, offsetMs: 2500_000 },
    { id: 'bkg_seed_13', ref: 'BK-RDW113', eventId: 'evt_monarch_tech', tierId: 'tier_monarch_main', userId: 'usr_att_ridwan', qty: 2, unitPriceCents: 4500000, offsetMs: 2400_000 },
    { id: 'bkg_seed_14', ref: 'BK-VER114', eventId: 'evt_palm_ember', tierId: 'tier_supper_chef', userId: 'usr_att_veronica', qty: 1, unitPriceCents: 4500000, offsetMs: 2300_000 },
    { id: 'bkg_seed_15', ref: 'BK-VIC115', eventId: 'evt_makurdi_devfest', tierId: 'tier_makurdi_gen', userId: 'usr_att_victor', qty: 1, unitPriceCents: 1000000, offsetMs: 2200_000 },
    { id: 'bkg_seed_16', ref: 'BK-WIN116', eventId: 'evt_gig_ai_bootcamp', tierId: 'tier_gig_student', userId: 'usr_att_winner', qty: 1, unitPriceCents: 500000, offsetMs: 2100_000 },
    // Confirmed booking for Blossom on VI Jazz Atelier (Front Table) so cancelling it immediately triggers waitlist offer to Chidiebere Nwachukwu
    { id: 'bkg_seed_jazz', ref: 'BK-JAZZ09', eventId: 'evt_vi_jazz_atelier', tierId: 'tier_jazz_table', userId: 'usr_att_blossom', qty: 1, unitPriceCents: 1800000, offsetMs: 7200_000 },
  ];

  for (const row of seededRoster) {
    const issuedAt = now - row.offsetMs;
    const qrToken = signTicketPayload(
      {
        v: 1,
        ref: row.ref,
        eventId: row.eventId,
        tierId: row.tierId,
        qty: row.qty,
        issuedAt,
      },
      qrSecret
    );
    insertBooking.run(
      row.id,
      row.ref,
      row.eventId,
      row.tierId,
      row.userId,
      row.qty,
      row.unitPriceCents,
      row.unitPriceCents * row.qty,
      issuedAt,
      qrToken,
      issuedAt
    );
  }

  // Seed Chidiebere Nwachukwu at position #1 in the Front Table waitlist
  db.prepare(
    `INSERT INTO waitlist_entries
     (id, event_id, tier_id, user_id, qty, status, offer_expires_at, created_at)
     VALUES (?, ?, ?, ?, 1, 'WAITING', NULL, ?)`
  ).run('wl_seed_chidiebere', 'evt_vi_jazz_atelier', 'tier_jazz_table', 'usr_att_chidiebere', now - 1800_000);
}
