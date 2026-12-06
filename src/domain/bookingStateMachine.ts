import { DomainError } from './errors.ts';

export type BookingStatus =
  | 'HELD'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'CHECKED_IN';

const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  HELD: ['CONFIRMED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['CANCELLED', 'CHECKED_IN'],
  CANCELLED: [],
  EXPIRED: [],
  CHECKED_IN: [],
};

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertValidBookingTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransitionBooking(from, to)) {
    throw new DomainError(
      'INVALID_TRANSITION',
      `Cannot transition booking from ${from} to ${to}`
    );
  }
}

/**
 * Only HELD and CONFIRMED bookings hold active seats in inventory.
 * Transitioning from either of those to CANCELLED or EXPIRED must release seats exactly once.
 */
export function shouldReleaseSeatsOnTransition(
  from: BookingStatus,
  to: BookingStatus
): boolean {
  assertValidBookingTransition(from, to);
  return (from === 'HELD' || from === 'CONFIRMED') && (to === 'CANCELLED' || to === 'EXPIRED');
}
