import { generateBookingRef } from '../src/domain/ids.ts';

const BOOKINGS = 100_000;
const LOOKUPS = 500;

interface RecordItem {
  ref: string;
  seatCount: number;
}

const list: RecordItem[] = [];
const map = new Map<string, RecordItem>();

for (let i = 0; i < BOOKINGS; i++) {
  const item = { ref: `${generateBookingRef()}-${i}`, seatCount: (i % 4) + 1 };
  list.push(item);
  map.set(item.ref, item);
}

const targets: string[] = [];
for (let i = 0; i < LOOKUPS; i++) {
  targets.push(list[Math.floor((i / LOOKUPS) * BOOKINGS)].ref);
}

const t0 = performance.now();
for (const ref of targets) {
  list.find((entry) => entry.ref === ref);
}
const arrayMs = performance.now() - t0;

const t1 = performance.now();
for (const ref of targets) {
  map.get(ref);
}
const mapMs = performance.now() - t1;

console.log(`Array.find (${LOOKUPS} lookups in ${BOOKINGS} bookings): ${arrayMs.toFixed(2)} ms`);
console.log(`Map.get    (${LOOKUPS} lookups in ${BOOKINGS} bookings): ${mapMs.toFixed(4)} ms`);
