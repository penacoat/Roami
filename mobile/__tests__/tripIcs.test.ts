import { describe, expect, it } from '@jest/globals';
import type { PlaceSummary, Trip, TripStopView } from '@roami/shared';

import { buildTripIcs } from '../src/logic/tripIcs';

const trip: Trip = {
  id: 'trip-1',
  ownerId: 'owner-1',
  city: 'Seattle',
  startDate: '2026-07-04',
  endDate: '2026-07-05',
  dailyWindow: { start: '09:00', end: '21:00' },
  startingPoints: [],
  walkingLimit: null,
  candidatePlaceIds: [],
  revision: 1,
  createdAt: '2026-07-01T10:00:00.000Z',
  updatedAt: '2026-07-02T10:30:00.000Z',
};

const place: PlaceSummary = {
  id: 'place-1',
  name: 'Pike Place Market',
  city: 'Seattle',
  latitude: 47.6097,
  longitude: -122.3425,
  category: 'market',
  openingHours: null,
  missingFields: [],
};

function stop(overrides: Partial<TripStopView> = {}): TripStopView {
  return {
    id: 'stop-1',
    tripId: trip.id,
    placeId: place.id,
    title: null,
    recommendationIds: [],
    day: 1,
    order: 1,
    startTime: '09:30',
    visitMinutes: 60,
    walkingMinutesFromPrevious: null,
    isFixed: false,
    isRequired: false,
    warnings: [],
    place,
    ...overrides,
  };
}

describe('buildTripIcs', () => {
  it('creates one event per timed stop with correct floating date-times and stable UIDs', () => {
    const ics = buildTripIcs(trip, [
      stop(),
      stop({ id: 'stop-2', day: 2, startTime: '11:00', visitMinutes: 45 }),
    ]);

    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:stop-1@roami.app');
    expect(ics).toContain('DTSTART:20260704T093000');
    expect(ics).toContain('DTEND:20260704T103000');
    expect(ics).toContain('DTSTART:20260705T110000');
    expect(ics).toContain('DTEND:20260705T114500');
    expect(buildTripIcs(trip, [stop()])).toContain('UID:stop-1@roami.app');
  });

  it('escapes commas, semicolons, backslashes, and newlines in text values', () => {
    const ics = buildTripIcs(trip, [
      stop({
        place: {
          ...place,
          name: 'Cafe, North; Annex\\Hall\nMorning',
          address: '1, Main; Wing\\East\r\nFloor 2',
        },
      }),
    ]);

    expect(ics).toContain('SUMMARY:Cafe\\, North\\; Annex\\\\Hall\\nMorning');
    expect(ics).toContain('LOCATION:1\\, Main\\; Wing\\\\East\\nFloor 2');
  });

  it('skips stops without a scheduled time', () => {
    const ics = buildTripIcs(trip, [stop(), stop({ id: 'untimed', startTime: null })]);

    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).not.toContain('UID:untimed@roami.app');
  });

  it('returns a valid empty calendar when there are no stops', () => {
    expect(buildTripIcs(trip, [])).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Roami//Trip itinerary//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    );
  });
});
