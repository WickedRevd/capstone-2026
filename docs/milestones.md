# Capstone Milestones (Builds 1–9)

## Build 1 — Domain Core
- Domain errors (`SOLD_OUT`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `EXPIRED`, `NOT_FOUND`, `INVALID_TRANSITION`, `ALREADY_CHECKED_IN`, `INVALID_SIGNATURE`)
- Cryptographically random IDs and human-readable booking references (`BK-XXXXXX`)
- Integer-only money math in whole cents (no floating-point currency)
- FIFO waitlist queue backed by an O(1) linked list (`WaitlistQueue`)
- Fast reference lookup via `Map`

## Build 2 — Search, Sorting, and Automated Tests
- Pure stable merge sort (`mergeSortEvents`) with configurable comparators (date, price, availability, title)
- Pure search & category/availability filtering
- User stories & acceptance criteria documented in `docs/user-stories.md`
- Automated `node:test` unit suite

## Build 3 — Architecture, State Machine, and Server Skeleton
- Layered architecture (`src/domain` pure rules, `src/server` persistence & services, `src/client` UI)
- Strict booking lifecycle state machine (`HELD` -> `CONFIRMED` | `EXPIRED` | `CANCELLED`; `CONFIRMED` -> `CANCELLED` | `CHECKED_IN`)
- Express server with `/api/health` and static asset serving

## Build 4 — REST API
- Event creation, editing, publishing, search, and tier management
- Booking hold, mock card payment confirmation, cancellation, and waitlist endpoints

## Build 5 — SQLite & Overselling Prevention
- Persistent SQLite schema (`node:sqlite` `DatabaseSync`) with parameterized statements and foreign keys
- Atomic seat reservation inside `BEGIN IMMEDIATE` transactions (`capacity - seats_sold >= qty`)
- Automated 50-buyer concurrency test confirming exactly 1 succeeds and 49 receive `SOLD_OUT`

## Build 6 — Frontend Experience
- Editorial event discovery, category & sort controls, event detail view, checkout hold countdown, and simulated card form

## Build 7 — Authentication & Role-Based Access
- Salted `scrypt` password hashing and server-verified Bearer tokens
- Strict ownership & role checks for Organizer, Attendee, and Staff accounts

## Build 8 — Refunds, Waitlists, Expiry & Clock Testing
- Time-tiered refund policy (100%, 50%, 25%, 0% based on hours before event start) with single-release seat invariants
- Automatic FIFO waitlist offer dispatch upon cancellation or expired offer cascade
- Controllable `Clock` abstraction for deterministic expiry tests and scheduled server sweepers

## Build 9 — Signed QR Check-In & Hardening
- HMAC-SHA256 signed QR ticket payloads with timing-safe signature verification
- Staff door scanner rejecting forged signatures, wrong-event tickets, unconfirmed/cancelled bookings, and duplicate scans
- Security headers and per-route rate limiting
