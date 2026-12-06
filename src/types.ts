export type UserRole = 'ATTENDEE' | 'ORGANIZER' | 'STAFF';

export type BookingStatus =
  | 'HELD'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'CHECKED_IN';

export type WaitlistStatus =
  | 'WAITING'
  | 'OFFERED'
  | 'CLAIMED'
  | 'EXPIRED'
  | 'CANCELLED';

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface TicketTierDto {
  id: string;
  eventId: string;
  name: string;
  priceCents: number;
  capacity: number;
  seatsSold: number;
  seatsRemaining: number;
  waitlistCount: number;
}

export interface EventDto {
  id: string;
  organizerId: string;
  organizerName: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  venue: string;
  city: string;
  startsAt: string;
  imageUrl: string;
  published: boolean;
  tiers: TicketTierDto[];
  minPriceCents: number;
  seatsRemaining: number;
  totalCapacity: number;
  assignedStaffEmails?: string[];
}

export interface BookingDto {
  id: string;
  bookingRef: string;
  eventId: string;
  eventTitle: string;
  eventVenue: string;
  eventCity: string;
  eventStartsAt: string;
  tierId: string;
  tierName: string;
  userId: string;
  attendeeName: string;
  attendeeEmail: string;
  qty: number;
  unitPriceCents: number;
  totalCents: number;
  refundCents: number;
  status: BookingStatus;
  holdExpiresAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  checkedInAt: string | null;
  qrToken: string | null;
  createdAt: string;
  refundQuote?: {
    refundPercent: number;
    refundCents: number;
    retainedCents: number;
    tierLabel: string;
    hoursUntilEvent: number;
  };
}

export interface WaitlistEntryDto {
  id: string;
  eventId: string;
  eventTitle: string;
  eventStartsAt: string;
  tierId: string;
  tierName: string;
  tierPriceCents: number;
  userId: string;
  attendeeName: string;
  attendeeEmail: string;
  qty: number;
  status: WaitlistStatus;
  position: number;
  offerExpiresAt: string | null;
  createdAt: string;
}

export interface CheckInResultDto {
  valid: boolean;
  bookingRef: string;
  attendeeName: string;
  tierName: string;
  qty: number;
  checkedInAt: string;
  eventTitle: string;
}
