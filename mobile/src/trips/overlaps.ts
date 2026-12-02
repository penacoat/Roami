import type { TripStopView } from '@roami/shared';
import { minutesOfDay } from '../logic/trips';

// finds activities on one day whose times overlap, as pairs [first, second]
export function findOverlaps(stops: TripStopView[]): TripStopView[][] {
  const pairs: TripStopView[][] = [];
  for (let i = 0; i < stops.length; i++) {
    for (let j = i + 1; j < stops.length; j++) {
      const a = stops[i];
      const b = stops[j];
      // activities without a time can't overlap
      if (a.startTime === null || b.startTime === null) continue;
      const aStart = minutesOfDay(a.startTime);
      const bStart = minutesOfDay(b.startTime);
      const aEnd = aStart + a.visitMinutes;
      const bEnd = bStart + b.visitMinutes;
      // they overlap if each one starts before the other one ends
      if (aStart < bEnd && bStart < aEnd) pairs.push([a, b]);
    }
  }
  return pairs;
}
