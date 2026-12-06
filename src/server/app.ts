import express, { type NextFunction, type Request, type Response } from 'express';
import { DomainError } from '../domain/errors.ts';
import type { EventSortKey } from '../domain/mergeSort.ts';
import type { UserSummary } from '../types.ts';
import { verifySessionToken } from './auth.ts';
import type { TicketingService } from './ticketingService.ts';

interface AuthenticatedRequest extends Request {
  user?: UserSummary;
}

function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests — please wait a moment and try again.',
        },
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createApiRouter(
  service: TicketingService,
  options: { sessionSecret: string; enableRateLimit?: boolean }
): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '256kb' }));

  const authLimiter =
    options.enableRateLimit !== false
      ? createRateLimiter({ windowMs: 60_000, maxRequests: 40 })
      : (_req: Request, _res: Response, next: NextFunction) => next();

  const writeLimiter =
    options.enableRateLimit !== false
      ? createRateLimiter({ windowMs: 60_000, maxRequests: 90 })
      : (_req: Request, _res: Response, next: NextFunction) => next();

  const resolveOptionalUser = (req: AuthenticatedRequest): UserSummary | null => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      return null;
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return null;
    }
    const claims = verifySessionToken(token, options.sessionSecret, service.now());
    const user = service.getUserById(claims.sub);
    if (!user) {
      throw new DomainError('UNAUTHORIZED', 'Account no longer exists');
    }
    req.user = user;
    return user;
  };

  const requireAuth = (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const user = resolveOptionalUser(req);
    if (!user) {
      throw new DomainError('UNAUTHORIZED', 'Authentication required');
    }
    next();
  };

  router.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date(service.now()).toISOString() });
  });

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  router.post('/auth/register', authLimiter, (req, res) => {
    const { name, email, password, role } = req.body ?? {};
    const result = service.registerUser({ name, email, password, role });
    res.status(201).json(result);
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const { email, password } = req.body ?? {};
    const result = service.loginUser({ email, password });
    res.json(result);
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // ---------------------------------------------------------------------------
  // Public Event Discovery
  // ---------------------------------------------------------------------------

  router.get('/events', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const onlyAvailable = req.query.available === 'true';
    const sort =
      typeof req.query.sort === 'string'
        ? (req.query.sort as EventSortKey)
        : 'date_asc';

    const events = service.listPublicEvents({ query, category, onlyAvailable, sort });
    res.json({ events });
  });

  router.get('/events/:id', (req: AuthenticatedRequest, res) => {
    let requester: UserSummary | null = null;
    try {
      requester = resolveOptionalUser(req);
    } catch {
      requester = null;
    }
    const event = service.getPublicEventById(String(req.params.id), requester);
    res.json({ event });
  });

  // ---------------------------------------------------------------------------
  // Attendee Bookings & Waitlists
  // ---------------------------------------------------------------------------

  router.get('/bookings/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const bookings = service.listUserBookings(req.user!.id);
    const waitlist = service.listUserWaitlist(req.user!.id);
    res.json({ bookings, waitlist });
  });

  router.post('/bookings/hold', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const { eventId, tierId, qty } = req.body ?? {};
    const booking = service.createBookingHold(req.user!, {
      eventId,
      tierId,
      qty: Number(qty),
    });
    res.status(201).json({ booking });
  });

  router.post('/bookings/:id/pay', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const { cardholderName, cardNumber, expiry, cvc } = req.body ?? {};
    const booking = service.confirmBookingPayment(req.user!, String(req.params.id), {
      cardholderName,
      cardNumber,
      expiry,
      cvc,
    });
    res.json({ booking });
  });

  router.post('/bookings/:id/cancel', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const booking = service.cancelBooking(req.user!, String(req.params.id));
    res.json({ booking });
  });

  router.post('/waitlist', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const { eventId, tierId, qty } = req.body ?? {};
    const entry = service.joinWaitlist(req.user!, {
      eventId,
      tierId,
      qty: Number(qty ?? 1),
    });
    res.status(201).json({ entry });
  });

  router.post('/waitlist/:id/claim', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const booking = service.claimWaitlistOffer(req.user!, String(req.params.id));
    res.status(201).json({ booking });
  });

  router.delete('/waitlist/:id', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const result = service.leaveOrDeclineWaitlist(req.user!, String(req.params.id));
    res.json(result);
  });

  // ---------------------------------------------------------------------------
  // Organizer Studio (Own Events Only)
  // ---------------------------------------------------------------------------

  router.get('/organizer/events', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.user!.role !== 'ORGANIZER') {
      throw new DomainError('FORBIDDEN', 'Organizer role required');
    }
    const events = service.listOrganizerEvents(req.user!.id);
    res.json({ events });
  });

  router.post('/organizer/events', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const event = service.createEvent(req.user!, req.body ?? {});
    res.status(201).json({ event });
  });

  router.patch('/organizer/events/:id', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const event = service.updateEvent(req.user!, String(req.params.id), req.body ?? {});
    res.json({ event });
  });

  router.get('/organizer/events/:id/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
    const data = service.listOrganizerEventBookings(req.user!, String(req.params.id));
    res.json(data);
  });

  // ---------------------------------------------------------------------------
  // Staff Door Check-In (Assigned Events Only)
  // ---------------------------------------------------------------------------

  router.get('/staff/events', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.user!.role !== 'STAFF') {
      throw new DomainError('FORBIDDEN', 'Staff role required');
    }
    const events = service.listStaffAssignedEvents(req.user!.id);
    res.json({ events });
  });

  router.get('/staff/events/:id/roster', requireAuth, (req: AuthenticatedRequest, res) => {
    const roster = service.listStaffEventRoster(req.user!, String(req.params.id));
    res.json({ roster });
  });

  router.post('/staff/check-in', requireAuth, writeLimiter, (req: AuthenticatedRequest, res) => {
    const { eventId, qrToken } = req.body ?? {};
    const result = service.checkInQrTicket(req.user!, { eventId, qrToken });
    res.json({ result });
  });

  // Error Handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
      return;
    }

    console.error('Unhandled API error:', err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred',
      },
    });
  });

  return router;
}

export function applySecurityHeaders(app: express.Express): void {
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    next();
  });
}
