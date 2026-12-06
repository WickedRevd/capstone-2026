import type {
  BookingDto,
  CheckInResultDto,
  EventDto,
  UserRole,
  UserSummary,
  WaitlistEntryDto,
} from '../types.ts';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code ?? 'REQUEST_FAILED';
    const message = data?.error?.message ?? `Request failed (${res.status})`;
    throw new ApiError(code, message, res.status);
  }
  return data as T;
}

export const api = {
  register(body: { name: string; email: string; password: string; role: UserRole }) {
    return request<{ user: UserSummary; token: string }>('/auth/register', {
      method: 'POST',
      body,
    });
  },

  login(body: { email: string; password: string }) {
    return request<{ user: UserSummary; token: string }>('/auth/login', {
      method: 'POST',
      body,
    });
  },

  listEvents(params: {
    q?: string;
    category?: string;
    available?: boolean;
    sort?: string;
  }) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.available) qs.set('available', 'true');
    if (params.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ events: EventDto[] }>(`/events${suffix}`);
  },

  getEvent(id: string, token?: string | null) {
    return request<{ event: EventDto }>(`/events/${encodeURIComponent(id)}`, { token });
  },

  getMyBookings(token: string) {
    return request<{ bookings: BookingDto[]; waitlist: WaitlistEntryDto[] }>(
      '/bookings/mine',
      { token }
    );
  },

  holdSeats(token: string, body: { eventId: string; tierId: string; qty: number }) {
    return request<{ booking: BookingDto }>('/bookings/hold', {
      method: 'POST',
      token,
      body,
    });
  },

  payBooking(
    token: string,
    bookingId: string,
    body: { cardholderName: string; cardNumber: string; expiry: string; cvc: string }
  ) {
    return request<{ booking: BookingDto }>(
      `/bookings/${encodeURIComponent(bookingId)}/pay`,
      {
        method: 'POST',
        token,
        body,
      }
    );
  },

  cancelBooking(token: string, bookingId: string) {
    return request<{ booking: BookingDto }>(
      `/bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: 'POST',
        token,
      }
    );
  },

  joinWaitlist(token: string, body: { eventId: string; tierId: string; qty: number }) {
    return request<{ entry: WaitlistEntryDto }>('/waitlist', {
      method: 'POST',
      token,
      body,
    });
  },

  claimWaitlist(token: string, waitlistId: string) {
    return request<{ booking: BookingDto }>(
      `/waitlist/${encodeURIComponent(waitlistId)}/claim`,
      {
        method: 'POST',
        token,
      }
    );
  },

  leaveWaitlist(token: string, waitlistId: string) {
    return request<{ removed: boolean }>(
      `/waitlist/${encodeURIComponent(waitlistId)}`,
      {
        method: 'DELETE',
        token,
      }
    );
  },

  listOrganizerEvents(token: string) {
    return request<{ events: EventDto[] }>('/organizer/events', { token });
  },

  createOrganizerEvent(
    token: string,
    body: {
      title: string;
      subtitle: string;
      description: string;
      category: string;
      venue: string;
      city: string;
      startsAt: string;
      published: boolean;
      tiers: Array<{ name: string; priceCents: number; capacity: number }>;
      staffEmails: string[];
    }
  ) {
    return request<{ event: EventDto }>('/organizer/events', {
      method: 'POST',
      token,
      body,
    });
  },

  updateOrganizerEvent(
    token: string,
    eventId: string,
    patch: {
      published?: boolean;
      staffEmails?: string[];
      addTier?: { name: string; priceCents: number; capacity: number };
    }
  ) {
    return request<{ event: EventDto }>(
      `/organizer/events/${encodeURIComponent(eventId)}`,
      {
        method: 'PATCH',
        token,
        body: patch,
      }
    );
  },

  getOrganizerEventBookings(token: string, eventId: string) {
    return request<{ bookings: BookingDto[]; waitlist: WaitlistEntryDto[] }>(
      `/organizer/events/${encodeURIComponent(eventId)}/bookings`,
      { token }
    );
  },

  listStaffEvents(token: string) {
    return request<{ events: EventDto[] }>('/staff/events', { token });
  },

  getStaffRoster(token: string, eventId: string) {
    return request<{ roster: BookingDto[] }>(
      `/staff/events/${encodeURIComponent(eventId)}/roster`,
      { token }
    );
  },

  checkInQr(token: string, body: { eventId: string; qrToken: string }) {
    return request<{ result: CheckInResultDto }>('/staff/check-in', {
      method: 'POST',
      token,
      body,
    });
  },
};
