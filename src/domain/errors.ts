export type DomainErrorCode =
  | 'SOLD_OUT'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'EXPIRED'
  | 'INVALID_TRANSITION'
  | 'ALREADY_CHECKED_IN'
  | 'INVALID_SIGNATURE'
  | 'RATE_LIMITED';

const STATUS_BY_CODE: Record<DomainErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SOLD_OUT: 409,
  INVALID_TRANSITION: 409,
  ALREADY_CHECKED_IN: 409,
  EXPIRED: 410,
  INVALID_SIGNATURE: 422,
  RATE_LIMITED: 429,
};

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.details = details;
  }
}
