import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.ts';
import type { UserRole, UserSummary } from '../types.ts';

export interface SessionClaims {
  sub: string;
  role: UserRole;
  exp: number;
}

const TOKEN_VERSION = 'STGS1';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function signSessionToken(
  user: Pick<UserSummary, 'id' | 'role'>,
  secret: string,
  nowMs = Date.now()
): string {
  const claims: SessionClaims = {
    sub: user.id,
    role: user.role,
    exp: nowMs + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret)
    .update(`${TOKEN_VERSION}.${encoded}`)
    .digest('base64url');
  return `${TOKEN_VERSION}.${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): SessionClaims {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) {
    throw new DomainError('UNAUTHORIZED', 'Invalid authentication token');
  }
  const [, encoded, providedSig] = parts;
  const expectedSig = createHmac('sha256', secret)
    .update(`${TOKEN_VERSION}.${encoded}`)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new DomainError('UNAUTHORIZED', 'Invalid authentication signature');
  }

  let claims: SessionClaims;
  try {
    claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionClaims;
  } catch {
    throw new DomainError('UNAUTHORIZED', 'Malformed authentication payload');
  }

  if (!claims.sub || !claims.role || typeof claims.exp !== 'number') {
    throw new DomainError('UNAUTHORIZED', 'Incomplete authentication claims');
  }
  if (nowMs > claims.exp) {
    throw new DomainError('UNAUTHORIZED', 'Session expired — please sign in again');
  }
  return claims;
}
