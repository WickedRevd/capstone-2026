export type Comparator<T> = (a: T, b: T) => number;

/**
 * Pure, stable top-down merge sort implementation.
 * Preserves relative order of equal elements (<= 0 picks left).
 */
export function mergeSort<T>(items: readonly T[], compare: Comparator<T>): T[] {
  if (items.length <= 1) {
    return items.slice();
  }
  const mid = Math.floor(items.length / 2);
  const left = mergeSort(items.slice(0, mid), compare);
  const right = mergeSort(items.slice(mid), compare);
  return merge(left, right, compare);
}

function merge<T>(left: T[], right: T[], compare: Comparator<T>): T[] {
  const result: T[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (compare(left[i], right[j]) <= 0) {
      result.push(left[i]);
      i += 1;
    } else {
      result.push(right[j]);
      j += 1;
    }
  }
  while (i < left.length) {
    result.push(left[i]);
    i += 1;
  }
  while (j < right.length) {
    result.push(right[j]);
    j += 1;
  }
  return result;
}

export interface SortableEventSummary {
  id: string;
  title: string;
  city: string;
  venue: string;
  category: string;
  startsAt: string;
  minPriceCents: number;
  seatsRemaining: number;
}

export type EventSortKey = 'date_asc' | 'price_asc' | 'price_desc' | 'seats_desc' | 'title_asc';

export function filterAndSortEvents<T extends SortableEventSummary>(
  events: readonly T[],
  options: {
    query?: string;
    category?: string;
    onlyAvailable?: boolean;
    sort?: EventSortKey;
  } = {}
): T[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const category = (options.category ?? 'All').trim();
  const onlyAvailable = Boolean(options.onlyAvailable);
  const sort = options.sort ?? 'date_asc';

  const filtered = events.filter((ev) => {
    if (category !== 'All' && ev.category !== category) {
      return false;
    }
    if (onlyAvailable && ev.seatsRemaining <= 0) {
      return false;
    }
    if (q.length > 0) {
      const haystack = `${ev.title} ${ev.venue} ${ev.city} ${ev.category}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const comparators: Record<EventSortKey, Comparator<T>> = {
    date_asc: (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    price_asc: (a, b) => a.minPriceCents - b.minPriceCents,
    price_desc: (a, b) => b.minPriceCents - a.minPriceCents,
    seats_desc: (a, b) => b.seatsRemaining - a.seatsRemaining,
    title_asc: (a, b) => a.title.localeCompare(b.title),
  };

  return mergeSort(filtered, comparators[sort]);
}
