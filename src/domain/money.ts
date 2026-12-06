import { DomainError } from './errors.ts';

export function assertWholeCents(amount: number, label = 'amount'): number {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new DomainError(
      'VALIDATION_ERROR',
      `${label} must be a non-negative integer in cents`
    );
  }
  return amount;
}

export function dollarsToCents(dollarsInput: string | number): number {
  const numeric = typeof dollarsInput === 'number' ? dollarsInput : Number(dollarsInput);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new DomainError('VALIDATION_ERROR', 'Price must be a valid non-negative amount');
  }
  return Math.round(numeric * 100);
}

export function multiplyCents(unitCents: number, qty: number): number {
  assertWholeCents(unitCents, 'unitCents');
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new DomainError('VALIDATION_ERROR', 'Quantity must be a positive integer');
  }
  return unitCents * qty;
}

export function percentageOfCents(totalCents: number, percent: number): number {
  assertWholeCents(totalCents, 'totalCents');
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new DomainError('VALIDATION_ERROR', 'Percent must be an integer between 0 and 100');
  }
  return Math.floor((totalCents * percent) / 100);
}

export function formatCents(cents: number, currency = 'NGN'): string {
  const safe = Number.isFinite(cents) ? cents : 0;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}
