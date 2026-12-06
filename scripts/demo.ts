import { openDatabase } from '../src/server/db.ts';
import { TicketingService } from '../src/server/ticketingService.ts';
import { formatCents } from '../src/domain/money.ts';

let now = Date.UTC(2026, 11, 5, 12, 0, 0);
const db = openDatabase(':memory:');
const service = new TicketingService(db, {
  clock: () => now,
  sessionSecret: 'demo-session-secret-32-chars-minimum',
  qrSecret: 'demo-qr-secret-32-chars-minimum-1234',
  holdDurationMs: 5 * 60 * 1000,
  waitlistOfferDurationMs: 2 * 60 * 1000,
});

const org = service.registerUser({
  name: 'Maya Lin',
  email: 'maya@demo.local',
  password: 'DemoPassword!1',
  role: 'ORGANIZER',
}).user;

const ada = service.registerUser({
  name: 'Ada Okafor',
  email: 'ada@demo.local',
  password: 'DemoPassword!1',
  role: 'ATTENDEE',
}).user;

const bayo = service.registerUser({
  name: 'Bayo Adeyemi',
  email: 'bayo@demo.local',
  password: 'DemoPassword!1',
  role: 'ATTENDEE',
}).user;

const event = service.createEvent(org, {
  title: 'Cedar Hall Chamber Night',
  subtitle: 'Intimate acoustic showcase',
  description: 'Three seats only for demonstration.',
  category: 'Music',
  venue: 'Cedar Hall',
  city: 'Lagos',
  startsAt: new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString(),
  published: true,
  tiers: [{ name: 'Front Row', priceCents: 5000, capacity: 3 }],
});

const tierId = event.tiers[0].id;
const adaHold = service.createBookingHold(ada, { eventId: event.id, tierId, qty: 2 });
const adaConfirmed = service.confirmBookingPayment(ada, adaHold.id, {
  cardholderName: 'Ada Okafor',
  cardNumber: '4242424242424242',
  expiry: '12/28',
  cvc: '424',
});
console.log(`Ada booked 2 of 3 seats (${adaConfirmed.bookingRef}, ${formatCents(adaConfirmed.totalCents)})`);

try {
  service.createBookingHold(bayo, { eventId: event.id, tierId, qty: 2 });
} catch (err) {
  console.log(`Bayo refused for asking for 2 when 1 is left: ${(err as Error).message}`);
}

const adaSingleHold = service.createBookingHold(ada, { eventId: event.id, tierId, qty: 1 });
service.confirmBookingPayment(ada, adaSingleHold.id, {
  cardholderName: 'Ada Okafor',
  cardNumber: '4242424242424242',
  expiry: '12/28',
  cvc: '424',
});

const wlBayo = service.joinWaitlist(bayo, { eventId: event.id, tierId, qty: 1 });
console.log(`Bayo joined FIFO waitlist at position #${wlBayo.position}`);

const cancelled = service.cancelBooking(ada, adaConfirmed.id);
console.log(`Ada cancelled ${cancelled.bookingRef}; refund=${formatCents(cancelled.refundCents)}`);

const bayoQueue = service.listUserWaitlist(bayo.id);
console.log(`Bayo waitlist status is now ${bayoQueue[0].status} (offer expires ${bayoQueue[0].offerExpiresAt})`);
