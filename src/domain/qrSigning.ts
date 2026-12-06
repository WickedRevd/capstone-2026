import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from './errors.ts';

export interface TicketQrPayload {
  v: 1;
  ref: string;
  eventId: string;
  tierId: string;
  qty: number;
  issuedAt: number;
}

const TOKEN_PREFIX = 'STG1';

export function signTicketPayload(payload: TicketQrPayload, secret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');
  return `${TOKEN_PREFIX}.${encodedPayload}.${signature}`;
}

export function verifyTicketToken(token: string, secret: string): TicketQrPayload {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    throw new DomainError('INVALID_SIGNATURE', 'Malformed ticket QR token');
  }

  const [, encodedPayload, providedSig] = parts;
  const expectedSig = createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new DomainError('INVALID_SIGNATURE', 'Forged or tampered ticket signature');
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as TicketQrPayload;

    if (
      parsed.v !== 1 ||
      typeof parsed.ref !== 'string' ||
      typeof parsed.eventId !== 'string' ||
      typeof parsed.tierId !== 'string' ||
      !Number.isInteger(parsed.qty) ||
      parsed.qty <= 0
    ) {
      throw new DomainError('INVALID_SIGNATURE', 'Corrupted ticket QR payload');
    }
    return parsed;
  } catch (err) {
    if (err instanceof DomainError) {
      throw err;
    }
    throw new DomainError('INVALID_SIGNATURE', 'Unreadable ticket QR payload');
  }
}
