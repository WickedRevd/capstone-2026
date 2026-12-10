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
  name: 'AKURA BEMGBA JAMES',
  email: 'akura@demo.local',
  password: 'DemoPassword!1',
  role: 'ORGANIZER',
}).user;

const blossom = service.registerUser({
  name: 'Blossom',
  email: 'blossom@demo.local',
  password: 'DemoPassword!1',
  role: 'ATTENDEE',
}).user;

const chidiebere = service.registerUser({
  name: 'Chidiebere Nwachukwu',
  email: 'chidiebere@demo.local',
  password: 'DemoPassword!1',
  role: 'ATTENDEE',
}).user;

const event = service.createEvent(org, {
  title: 'GIG AND BITES RESOURCES AI BOOTCAMP',
  subtitle: 'Hands-on AI engineering showcase',
  description: 'Three seats only for demonstration.',
  category: 'Tech',
  venue: 'ICT College of Education, Katsina-Ala',
  city: 'Katsina-Ala',
  startsAt: new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString(),
  published: true,
  tiers: [{ name: 'Front Row', priceCents: 500000, capacity: 3 }],
});

const tierId = event.tiers[0].id;
const blossomHold = service.createBookingHold(blossom, { eventId: event.id, tierId, qty: 2 });
const blossomConfirmed = service.confirmBookingPayment(blossom, blossomHold.id, {
  cardholderName: 'Blossom',
  cardNumber: '4242424242424242',
  expiry: '12/28',
  cvc: '424',
});
console.log(`Blossom booked 2 of 3 seats (${blossomConfirmed.bookingRef}, ${formatCents(blossomConfirmed.totalCents)})`);

try {
  service.createBookingHold(chidiebere, { eventId: event.id, tierId, qty: 2 });
} catch (err) {
  console.log(`Chidiebere Nwachukwu refused for asking for 2 when 1 is left: ${(err as Error).message}`);
}

const blossomSingleHold = service.createBookingHold(blossom, { eventId: event.id, tierId, qty: 1 });
service.confirmBookingPayment(blossom, blossomSingleHold.id, {
  cardholderName: 'Blossom',
  cardNumber: '4242424242424242',
  expiry: '12/28',
  cvc: '424',
});

const wlChidiebere = service.joinWaitlist(chidiebere, { eventId: event.id, tierId, qty: 1 });
console.log(`Chidiebere Nwachukwu joined FIFO waitlist at position #${wlChidiebere.position}`);

const cancelled = service.cancelBooking(blossom, blossomConfirmed.id);
console.log(`Blossom cancelled ${cancelled.bookingRef}; refund=${formatCents(cancelled.refundCents)}`);

const chidiebereQueue = service.listUserWaitlist(chidiebere.id);
console.log(`Chidiebere Nwachukwu waitlist status is now ${chidiebereQueue[0].status} (offer expires ${chidiebereQueue[0].offerExpiresAt})`);
