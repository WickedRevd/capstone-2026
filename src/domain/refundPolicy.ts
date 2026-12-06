import { assertWholeCents, percentageOfCents } from './money.ts';

export interface RefundQuote {
  refundPercent: number;
  refundCents: number;
  retainedCents: number;
  tierLabel: string;
  hoursUntilEvent: number;
}

const HOUR_MS = 60 * 60 * 1000;

export function calculateRefund(params: {
  totalCents: number;
  eventStartsAtMs: number;
  cancelledAtMs: number;
}): RefundQuote {
  const totalCents = assertWholeCents(params.totalCents, 'totalCents');
  const diffMs = params.eventStartsAtMs - params.cancelledAtMs;
  const hoursUntilEvent = Math.max(0, Math.floor(diffMs / HOUR_MS));

  let refundPercent = 0;
  let tierLabel = 'Under 24 hours before event — Non-refundable';

  if (diffMs >= 168 * HOUR_MS) {
    refundPercent = 100;
    tierLabel = '7+ days before event — 100% refund';
  } else if (diffMs >= 48 * HOUR_MS) {
    refundPercent = 50;
    tierLabel = '48 hours to 7 days before event — 50% refund';
  } else if (diffMs >= 24 * HOUR_MS) {
    refundPercent = 25;
    tierLabel = '24 to 48 hours before event — 25% refund';
  }

  const refundCents = percentageOfCents(totalCents, refundPercent);
  const retainedCents = totalCents - refundCents;

  return {
    refundPercent,
    refundCents,
    retainedCents,
    tierLabel,
    hoursUntilEvent,
  };
}
