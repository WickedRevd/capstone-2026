# AI Engineering Log

## Build 1–3: Domain Core, Merge Sort & State Machine
- **Asked**: Design a framework-agnostic pure domain layer in `src/domain/` covering typed domain errors, integer-cent money math, O(1) linked-list FIFO waitlist queue, stable merge sort, booking lifecycle state machine, and HMAC ticket payload signing.
- **Returned**: Modular TypeScript domain modules with zero I/O imports (`errors.ts`, `ids.ts`, `money.ts`, `waitlistQueue.ts`, `mergeSort.ts`, `bookingStateMachine.ts`, `refundPolicy.ts`, `qrSigning.ts`).
- **Review & Adjustments**: Verified that `waitlistQueue.ts` supports middle-node removal in O(1) via node map, and `refundPolicy.ts` uses `Math.floor` on integer cents so fractional cents never drift.

## Build 4–5: SQLite Persistence & Atomic Concurrency Control
- **Asked**: Implement persistent `node:sqlite` (`DatabaseSync`) storage with parameterized queries and atomic reservation transactions that survive 50 concurrent buyers competing for 1 seat.
- **Returned**: `src/server/db.ts` and `src/server/ticketingService.ts` using `BEGIN IMMEDIATE` transactions and guarded updates (`capacity - seats_sold >= ?`).
- **Review & Adjustments**: Ensured `seats_sold` is incremented atomically and decremented/re-allocated inside a single transaction during cancellations and offer expirations so seats can never be double-released.

## Build 6–9: Full-Stack UI, RBAC Auth, Waitlist Cascade & Signed QR Check-In
- **Asked**: Build the React storefront, Organizer Studio, Staff Door Scanner, scrypt authentication, controllable clock sweeper, security headers, and rate limiting.
- **Returned**: Full-stack Express + Vite React SPA with `node:test` automated verification across all hard problems.
- **Review & Adjustments**: Kept auth Bearer tokens in React memory (never `localStorage`), validated all server ownership checks per role, and verified iframe-safe security headers.
