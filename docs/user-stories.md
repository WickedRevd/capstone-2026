# Product Backlog & User Stories

## Organizer Stories
1. **Create & Publish Events**: As an Organizer, I can create an event with title, venue, city, category, start time, and ticket tiers (with integer cent pricing and capacity) and publish it so attendees can discover and book it.
2. **Manage Own Event Bookings**: As an Organizer, I can inspect bookings, revenue, and waitlist queues strictly for events I own, and assign staff members by email to handle door check-in.

## Attendee Stories
3. **Search, Filter & Sort**: As an Attendee, I can search events by keyword, filter by category or availability, and sort by date, lowest price, or remaining seats.
4. **Reserve & Pay Under Hold Timer**: As an Attendee, I can reserve available seats (holding inventory for 5 minutes with a visible countdown) and complete a simulated card payment to confirm my booking.
5. **Prevent Overselling**: As an Attendee competing for the final ticket simultaneously with other buyers, only one reservation succeeds atomically; all others receive a clear `SOLD_OUT` response.
6. **Time-Tiered Cancellation & Refund**: As an Attendee, I can cancel a confirmed booking and receive the exact policy refund (100% at >= 7 days, 50% at 48h–7d, 25% at 24h–48h, 0% under 24h), releasing seats back into inventory or the waitlist exactly once.
7. **FIFO Waitlist & Timed Offers**: As an Attendee, when a tier is sold out I can join the waitlist; when seats free up, the longest-waiting person receives a limited-time offer that automatically advances to the next person if it expires or is declined.
8. **Signed QR Ticket Pass**: As an Attendee, I can view and copy/scan my signed QR ticket pass for confirmed bookings.

## Staff Stories
9. **Door Check-In Verification**: As Staff assigned to an event, I can scan or paste a QR ticket token at the door and verify entry while rejecting forged tokens, wrong-event passes, unconfirmed/cancelled bookings, and duplicate check-ins.
