import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { assertValidBookingTransition } from '../src/domain/bookingStateMachine.ts';
import { DomainError } from '../src/domain/errors.ts';
import { mergeSort } from '../src/domain/mergeSort.ts';
import { formatCents, multiplyCents, percentageOfCents } from '../src/domain/money.ts';
import { calculateRefund } from '../src/domain/refundPolicy.ts';
import { WaitlistQueue } from '../src/domain/waitlistQueue.ts';
import { createApiRouter } from '../src/server/app.ts';
import { openDatabase } from '../src/server/db.ts';
import { TicketingService } from '../src/server/ticketingService.ts';

const TEST_SESSION_SECRET = 'test-session-secret-at-least-32-chars';
const TEST_QR_SECRET = 'test-qr-secret-at-least-32-characters';

function createTestHarness() {
  let now = Date.UTC(2026, 11, 5, 12, 0, 0);
  const db = openDatabase(':memory:');
  const service = new TicketingService(db, {
    clock: () => now,
    sessionSecret: TEST_SESSION_SECRET,
    qrSecret: TEST_QR_SECRET,
    holdDurationMs: 5 * 60 * 1000,
    waitlistOfferDurationMs: 2 * 60 * 1000,
  });
  return {
    db,
    service,
    getNow: () => now,
    advanceTime: (ms: number) => {
      now += ms;
    },
  };
}

test('Domain: integer money math, stable mergeSort, FIFO WaitlistQueue, and state machine', () => {
  assert.equal(multiplyCents(4950, 3), 14850);
  assert.equal(percentageOfCents(8500, 25), 2125);
  assert.equal(formatCents(12000), '₦120.00');

  const items = [
    { id: 'a', price: 200 },
    { id: 'b', price: 100 },
    { id: 'c', price: 200 },
  ];
  const sorted = mergeSort(items, (x, y) => x.price - y.price);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['b', 'a', 'c']
  );

  const q = new WaitlistQueue<string>();
  assert.equal(q.enqueue('u1', 'Abigail'), true);
  assert.equal(q.enqueue('u1', 'Abigail'), false);
  assert.equal(q.enqueue('u2', 'Blossom'), true);
  assert.equal(q.enqueue('u3', 'Chidiebere'), true);
  assert.equal(q.remove('u2'), 'Blossom');
  assert.equal(q.dequeue(), 'Abigail');
  assert.equal(q.dequeue(), 'Chidiebere');
  assert.equal(q.size, 0);

  assert.throws(
    () => assertValidBookingTransition('CANCELLED', 'CONFIRMED'),
    (err: unknown) => err instanceof DomainError && err.code === 'INVALID_TRANSITION'
  );
});

test('Hard Problem 1 (Overselling): 50 concurrent HTTP requests for 1 last seat -> 1 succeeds, 49 SOLD_OUT', async () => {
  const { service, getNow } = createTestHarness();
  const org = service.registerUser({
    name: 'Org One',
    email: 'org1@test.local',
    password: 'Password123!',
    role: 'ORGANIZER',
  }).user;

  const event = service.createEvent(org, {
    title: 'Single Seat Concert',
    description: 'Only 1 seat',
    category: 'Music',
    venue: 'Hall A',
    city: 'Lagos',
    startsAt: new Date(getNow() + 10 * 86400_000).toISOString(),
    published: true,
    tiers: [{ name: 'Last Seat', priceCents: 10000, capacity: 1 }],
  });

  const buyers = Array.from({ length: 50 }, (_, idx) =>
    service.registerUser({
      name: `Buyer ${idx}`,
      email: `buyer${idx}@test.local`,
      password: 'Password123!',
      role: 'ATTENDEE',
    })
  );

  const app = express();
  app.use(
    '/api',
    createApiRouter(service, {
      sessionSecret: TEST_SESSION_SECRET,
      enableRateLimit: false,
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const responses = await Promise.all(
      buyers.map((buyer) =>
        fetch(`${baseUrl}/api/bookings/hold`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${buyer.token}`,
          },
          body: JSON.stringify({
            eventId: event.id,
            tierId: event.tiers[0].id,
            qty: 1,
          }),
        }).then(async (res) => ({ status: res.status, body: await res.json() }))
      )
    );

    const successes = responses.filter((r) => r.status === 201);
    const soldOuts = responses.filter(
      (r) => r.status === 409 && r.body?.error?.code === 'SOLD_OUT'
    );

    assert.equal(successes.length, 1);
    assert.equal(soldOuts.length, 49);

    const refreshed = service.getPublicEventById(event.id);
    assert.equal(refreshed.tiers[0].seatsSold, 1);
    assert.equal(refreshed.tiers[0].seatsRemaining, 0);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test('Hard Problem 2 (Refunds): tiered policy accuracy and single-release seat invariant', () => {
  const baseStart = Date.UTC(2026, 11, 20, 18, 0, 0);
  const HOUR = 3600_000;

  assert.equal(
    calculateRefund({ totalCents: 10000, eventStartsAtMs: baseStart, cancelledAtMs: baseStart - 168 * HOUR }).refundCents,
    10000
  );
  assert.equal(
    calculateRefund({ totalCents: 10000, eventStartsAtMs: baseStart, cancelledAtMs: baseStart - 72 * HOUR }).refundCents,
    5000
  );
  assert.equal(
    calculateRefund({ totalCents: 10000, eventStartsAtMs: baseStart, cancelledAtMs: baseStart - 30 * HOUR }).refundCents,
    2500
  );
  assert.equal(
    calculateRefund({ totalCents: 10000, eventStartsAtMs: baseStart, cancelledAtMs: baseStart - 12 * HOUR }).refundCents,
    0
  );

  const { service, getNow } = createTestHarness();
  const org = service.registerUser({
    name: 'Org Two',
    email: 'org2@test.local',
    password: 'Password123!',
    role: 'ORGANIZER',
  }).user;
  const att = service.registerUser({
    name: 'Attendee Refund',
    email: 'attrefund@test.local',
    password: 'Password123!',
    role: 'ATTENDEE',
  }).user;

  const event = service.createEvent(org, {
    title: 'Refundable Gala',
    description: 'Testing single release',
    category: 'Design',
    venue: 'Atrium',
    city: 'Abuja',
    startsAt: new Date(getNow() + 72 * HOUR).toISOString(),
    published: true,
    tiers: [{ name: 'Standard', priceCents: 12000, capacity: 5 }],
  });

  const hold = service.createBookingHold(att, {
    eventId: event.id,
    tierId: event.tiers[0].id,
    qty: 2,
  });
  const confirmed = service.confirmBookingPayment(att, hold.id, {
    cardholderName: 'Att',
    cardNumber: '4242424242424242',
    expiry: '08/29',
    cvc: '123',
  });

  const cancelled = service.cancelBooking(att, confirmed.id);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.refundCents, 12000); // 50% of 2 * $120 = $120

  // Second cancel attempt must fail and must NOT double-release seats
  assert.throws(
    () => service.cancelBooking(att, confirmed.id),
    (err: unknown) => err instanceof DomainError && err.code === 'INVALID_TRANSITION'
  );

  const after = service.getPublicEventById(event.id);
  assert.equal(after.tiers[0].seatsSold, 0);
  assert.equal(after.tiers[0].seatsRemaining, 5);
});

test('Hard Problem 3 (Waitlists & Controllable Clock): FIFO offer cascades when timed offer expires', () => {
  const { service, getNow, advanceTime } = createTestHarness();
  const org = service.registerUser({
    name: 'Org Three',
    email: 'org3@test.local',
    password: 'Password123!',
    role: 'ORGANIZER',
  }).user;
  const buyerA = service.registerUser({
    name: 'Buyer A',
    email: 'buyera@test.local',
    password: 'Password123!',
    role: 'ATTENDEE',
  }).user;
  const waiter1 = service.registerUser({
    name: 'Waiter 1',
    email: 'waiter1@test.local',
    password: 'Password123!',
    role: 'ATTENDEE',
  }).user;
  const waiter2 = service.registerUser({
    name: 'Waiter 2',
    email: 'waiter2@test.local',
    password: 'Password123!',
    role: 'ATTENDEE',
  }).user;

  const event = service.createEvent(org, {
    title: 'Sold Out Jazz',
    description: '1 seat capacity',
    category: 'Music',
    venue: 'Jazz Cellar',
    city: 'Ibadan',
    startsAt: new Date(getNow() + 10 * 86400_000).toISOString(),
    published: true,
    tiers: [{ name: 'Table', priceCents: 8000, capacity: 1 }],
  });

  const tierId = event.tiers[0].id;
  const holdA = service.createBookingHold(buyerA, { eventId: event.id, tierId, qty: 1 });
  service.confirmBookingPayment(buyerA, holdA.id, {
    cardholderName: 'Buyer A',
    cardNumber: '4242424242424242',
    expiry: '08/29',
    cvc: '123',
  });

  service.joinWaitlist(waiter1, { eventId: event.id, tierId, qty: 1 });
  advanceTime(1000);
  service.joinWaitlist(waiter2, { eventId: event.id, tierId, qty: 1 });

  // Buyer A cancels -> Waiter 1 (oldest) gets OFFERED
  service.cancelBooking(buyerA, holdA.id);
  let w1 = service.listUserWaitlist(waiter1.id);
  let w2 = service.listUserWaitlist(waiter2.id);
  assert.equal(w1[0].status, 'OFFERED');
  assert.equal(w2[0].status, 'WAITING');

  // Advance clock past 2-minute waitlist offer window -> offer passes to Waiter 2
  advanceTime(2 * 60 * 1000 + 1);
  service.sweepExpired();

  w1 = service.listUserWaitlist(waiter1.id);
  w2 = service.listUserWaitlist(waiter2.id);
  assert.equal(w1[0].status, 'EXPIRED');
  assert.equal(w2[0].status, 'OFFERED');

  // Waiter 2 claims and pays
  const claimedHold = service.claimWaitlistOffer(waiter2, w2[0].id);
  const confirmed2 = service.confirmBookingPayment(waiter2, claimedHold.id, {
    cardholderName: 'Waiter 2',
    cardNumber: '4242424242424242',
    expiry: '09/29',
    cvc: '999',
  });
  assert.equal(confirmed2.status, 'CONFIRMED');
  assert(confirmed2.qrToken);
});

test('Security & QR Check-In: rejects forged tokens, duplicate scans, and unassigned staff', () => {
  const { service, getNow, advanceTime } = createTestHarness();
  const org = service.registerUser({
    name: 'Org Four',
    email: 'org4@test.local',
    password: 'Password123!',
    role: 'ORGANIZER',
  }).user;
  const otherOrg = service.registerUser({
    name: 'Other Org',
    email: 'otherorg@test.local',
    password: 'Password123!',
    role: 'ORGANIZER',
  }).user;
  const staffAssigned = service.registerUser({
    name: 'Assigned Staff',
    email: 'staff1@test.local',
    password: 'Password123!',
    role: 'STAFF',
  }).user;
  const staffOther = service.registerUser({
    name: 'Unassigned Staff',
    email: 'staff2@test.local',
    password: 'Password123!',
    role: 'STAFF',
  }).user;
  const attendee = service.registerUser({
    name: 'Guest',
    email: 'guest@test.local',
    password: 'Password123!',
    role: 'ATTENDEE',
  }).user;

  const event = service.createEvent(org, {
    title: 'Door Verification Test',
    description: 'Signed QR test',
    category: 'Exhibition',
    venue: 'Gallery 1',
    city: 'Port Harcourt',
    startsAt: new Date(getNow() + 5 * 86400_000).toISOString(),
    published: true,
    tiers: [{ name: 'Entry', priceCents: 4000, capacity: 10 }],
    staffEmails: [staffAssigned.email],
  });

  // Other organizer cannot view bookings
  assert.throws(
    () => service.listOrganizerEventBookings(otherOrg, event.id),
    (err: unknown) => err instanceof DomainError && err.code === 'FORBIDDEN'
  );

  // Unpaid hold expires when clock passes hold window
  const expiredHold = service.createBookingHold(attendee, {
    eventId: event.id,
    tierId: event.tiers[0].id,
    qty: 1,
  });
  advanceTime(6 * 60 * 1000);
  assert.throws(
    () =>
      service.confirmBookingPayment(attendee, expiredHold.id, {
        cardholderName: 'Guest',
        cardNumber: '4242424242424242',
        expiry: '12/29',
        cvc: '111',
      }),
    (err: unknown) => err instanceof DomainError && err.code === 'EXPIRED'
  );

  // Fresh booking confirmed
  const hold = service.createBookingHold(attendee, {
    eventId: event.id,
    tierId: event.tiers[0].id,
    qty: 1,
  });
  const confirmed = service.confirmBookingPayment(attendee, hold.id, {
    cardholderName: 'Guest',
    cardNumber: '4242424242424242',
    expiry: '12/29',
    cvc: '111',
  });
  assert(confirmed.qrToken);

  // Forged token rejected
  const tamperedToken = `${confirmed.qrToken.slice(0, -4)}XXXX`;
  assert.throws(
    () =>
      service.checkInQrTicket(staffAssigned, {
        eventId: event.id,
        qrToken: tamperedToken,
      }),
    (err: unknown) => err instanceof DomainError && err.code === 'INVALID_SIGNATURE'
  );

  // Unassigned staff rejected
  assert.throws(
    () =>
      service.checkInQrTicket(staffOther, {
        eventId: event.id,
        qrToken: confirmed.qrToken!,
      }),
    (err: unknown) => err instanceof DomainError && err.code === 'FORBIDDEN'
  );

  // Valid scan succeeds once
  const scan1 = service.checkInQrTicket(staffAssigned, {
    eventId: event.id,
    qrToken: confirmed.qrToken!,
  });
  assert.equal(scan1.valid, true);
  assert.equal(scan1.bookingRef, confirmed.bookingRef);

  // Repeated scan rejected
  assert.throws(
    () =>
      service.checkInQrTicket(staffAssigned, {
        eventId: event.id,
        qrToken: confirmed.qrToken!,
      }),
    (err: unknown) => err instanceof DomainError && err.code === 'ALREADY_CHECKED_IN'
  );
});
