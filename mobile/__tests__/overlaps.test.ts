import { expect, it } from '@jest/globals';
import type { TripStopView } from '@roami/shared';
import { findOverlaps } from '../src/trips/overlaps';

// a pretend activity with just the parts findOverlaps looks at
function stop(id: string, startTime: string | null, visitMinutes = 60) {
  return { id, startTime, visitMinutes } as TripStopView;
}

it('finds two activities at the same time', () => {
  const lunch = stop('a', '12:00');
  const museum = stop('b', '12:30');
  expect(findOverlaps([lunch, museum])).toEqual([[lunch, museum]]);
});

it('does not warn when one ends right as the next starts', () => {
  expect(findOverlaps([stop('a', '12:00'), stop('b', '13:00')])).toEqual([]);
});

it('ignores activities without a time', () => {
  expect(findOverlaps([stop('a', '12:00'), stop('b', null)])).toEqual([]);
});
