// Runs the real trip services and repositories against an in-memory Firestore
// that mimics the security rules (test-utils/fakeFirestore.ts).
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { TripView } from '@roami/shared';

import { ApiError } from '../src/api';
import {
  addStop,
  applyItinerary,
  moveStop,
  removeStop,
  updateStopTime,
} from '../src/services/RevisionService';
import {
  addCandidate,
  createTrip,
  deleteTrip,
  getTrip,
  listTrips,
  removeCandidate,
  setTripArchived,
} from '../src/services/TripService';
import { fake } from '../test-utils/fakeFirestore';

jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore').firestoreModule);
jest.mock('../src/repositories/firestore', () => ({ db: {} }));
jest.mock('../src/auth/AuthService', () => ({
  getCurrentUserId: () => require('../test-utils/fakeFirestore').fake.uid,
}));

const NEW_TRIP = {
  city: 'Seattle',
  startDate: '2026-11-03',
  endDate: '2026-11-05',
  dailyWindow: { start: '09:00', end: '21:00' },
};

const place = (id: string, name: string) => ({
  id,
  name,
  city: 'Seattle',
  latitude: 47.6,
  longitude: -122.3,
  category: 'cafe',
  openingHours: null,
  missingFields: ['openingHours'],
  source: { provider: 'manual', providerId: null, retrievedAt: '2026-10-01T12:00:00Z' },
  updatedAt: '2026-10-01T12:00:00Z',
});

function seedRecommendation(id: string) {
  fake.seed(`recommendations/${id}`, {
    id,
    authorId: 'alice',
    placeId: 'p1',
    description: `Postcard ${id}`,
    tags: [],
    visitDate: null,
    sourceLinks: [],
    moderationStatus: 'active',
    createdAt: '2026-10-30T12:00:00Z',
  });
}

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ code });
}

/** Creates a trip as alice with places p1..p7 in the catalog. */
async function aliceTrip(): Promise<TripView> {
  fake.uid = 'alice';
  return (await createTrip(NEW_TRIP)).trip;
}

beforeEach(() => {
  fake.reset();
  for (let i = 1; i <= 7; i += 1) fake.seed(`places/p${i}`, place(`p${i}`, `Place ${i}`));
});

it('retains merged recommendation sources through suggestion storage and generated plans', async () => {
  seedRecommendation('r1');
  seedRecommendation('r2');
  const view = await aliceTrip();
  await addCandidate({ tripId: view.trip.id, placeId: 'p1', recommendationIds: ['r1'] });
  await addCandidate({ tripId: view.trip.id, placeId: 'p1', recommendationIds: ['r1', 'r2'] });
  const loaded = (await getTrip({ tripId: view.trip.id })).trip;
  expect(loaded.trip.candidateRecommendationIds).toEqual({ p1: ['r1', 'r2'] });
  const { trip: planned } = await applyItinerary({
    tripId: view.trip.id,
    expectedRevision: loaded.trip.revision,
    placeIds: ['p1'],
    strategy: 'earlier',
  });
  expect(planned.stops[0].recommendationIds).toEqual(['r1', 'r2']);
  await removeCandidate({ tripId: view.trip.id, placeId: 'p1' });
  const after = (await getTrip({ tripId: view.trip.id })).trip;
  expect(after.trip.candidateRecommendationIds).toEqual({});
  expect(after.stops[0].recommendationIds).toEqual(['r1', 'r2']);
});

it('combines candidate and current sources when adding a day stop manually', async () => {
  seedRecommendation('r1');
  seedRecommendation('r2');
  const view = await aliceTrip();
  const candidate = await addCandidate({
    tripId: view.trip.id,
    placeId: 'p1',
    recommendationIds: ['r1'],
  });
  const { trip } = await addStop({
    tripId: view.trip.id,
    expectedRevision: candidate.trip.trip.revision,
    placeId: 'p1',
    recommendationIds: ['r2', 'r1'],
    day: 1,
    visitMinutes: 60,
  });
  expect(trip.stops[0].recommendationIds).toEqual(['r1', 'r2']);
});

it('skips a hard-deleted recommendation but keeps its trip stop', async () => {
  const view = await aliceTrip();
  seedRecommendation('r-deleted');
  const { trip } = await addStop({
    tripId: view.trip.id,
    expectedRevision: 1,
    placeId: 'p1',
    recommendationIds: ['r-deleted'],
    day: 1,
    visitMinutes: 60,
  });
  const stopId = trip.stops[0]?.id;
  expect(stopId).toBeTruthy();

  fake.docs.delete('recommendations/r-deleted');
  const loaded = await getTrip({ tripId: view.trip.id });

  expect(loaded.trip.stops).toHaveLength(1);
  expect(loaded.trip.stops[0]?.recommendationIds).toEqual([]);
  expect(fake.get(`tripStops/${stopId}`)).toBeDefined();
  expect(fake.get(`tripStops/${stopId}`)?.recommendationIds).toEqual(['r-deleted']);
});

it('refuses too many candidate sources without changing the stored trip', async () => {
  const view = await aliceTrip();
  await rejectsWith(
    addCandidate({
      tripId: view.trip.id,
      placeId: 'p1',
      recommendationIds: Array.from({ length: 26 }, (_, i) => `r${i}`),
    }),
    'invalid-argument',
  );
  expect((await getTrip({ tripId: view.trip.id })).trip.trip.revision).toBe(1);
});

describe('createTrip', () => {
  it('saves a trip at revision 1 owned by the signed-in user', async () => {
    const view = await aliceTrip();
    expect(view.trip).toMatchObject({ ownerId: 'alice', city: 'Seattle', revision: 1 });
    expect(view.candidates).toEqual([]);
    expect(view.stops).toEqual([]);
    expect(fake.get(`trips/${view.trip.id}`)).toEqual(view.trip);
  });
  it('persists and returns label-only and coordinate starting points plus walking preferences', async () => {
    fake.uid = 'alice';
    const request = {
      ...NEW_TRIP,
      startingPoints: [
        { label: 'My hotel' },
        { label: 'University of Washington', latitude: 47.655, longitude: -122.3035 },
      ],
      walkingLimit: { type: 'distance' as const, value: 3_500 },
    };
    const created = await createTrip(request);
    expect(fake.get(`trips/${created.trip.trip.id}`)).toMatchObject({
      startingPoints: request.startingPoints,
      walkingLimit: request.walkingLimit,
    });
    const loaded = await getTrip({ tripId: created.trip.trip.id });
    expect(loaded.trip.trip).toMatchObject({
      startingPoints: request.startingPoints,
      walkingLimit: request.walkingLimit,
    });
  });
  it('keeps trips without preferences compatible', async () => {
    const view = await aliceTrip();
    expect(view.trip.startingPoints).toEqual([]);
    expect(view.trip.walkingLimit).toBeNull();
    expect((await getTrip({ tripId: view.trip.id })).trip.trip.walkingLimit).toBeNull();
  });
  it('refuses invalid dates without saving anything', async () => {
    fake.uid = 'alice';
    await rejectsWith(createTrip({ ...NEW_TRIP, endDate: '2026-11-01' }), 'invalid-argument');
    expect(fake.all('trips')).toEqual([]);
  });
  it('requires sign-in', async () => {
    await rejectsWith(createTrip(NEW_TRIP), 'unauthenticated');
  });
});

describe('listTrips and getTrip', () => {
  it('lists only your own trips, with counts', async () => {
    const view = await aliceTrip();
    await addCandidate({ tripId: view.trip.id, placeId: 'p1' });
    await addStop({
      tripId: view.trip.id,
      expectedRevision: 2,
      placeId: 'p2',
      day: 1,
      visitMinutes: 60,
    });
    fake.uid = 'bob';
    await createTrip({ ...NEW_TRIP, city: 'Portland' });

    fake.uid = 'alice';
    const { trips } = await listTrips({});
    expect(trips).toEqual([
      {
        id: view.trip.id,
        city: 'Seattle',
        startDate: '2026-11-03',
        endDate: '2026-11-05',
        candidateCount: 1,
        stopCount: 1,
      },
    ]);
  });
  it("answers not-found for a missing trip and for someone else's trip", async () => {
    const view = await aliceTrip();
    fake.uid = 'carol';
    await rejectsWith(getTrip({ tripId: view.trip.id }), 'not-found');
    await rejectsWith(getTrip({ tripId: 'no-such-trip' }), 'not-found');
  });
  it('lets a viewer the trip was shared with read it', async () => {
    const view = await aliceTrip();
    fake.seed(`tripShares/${view.trip.id}`, { tripId: view.trip.id, viewerIds: ['bob'] });
    fake.uid = 'bob';
    await expect(getTrip({ tripId: view.trip.id })).resolves.toMatchObject({
      trip: { trip: { id: view.trip.id } },
    });
  });
});

it('deletes an owned itinerary, its stops, and its share after checking the revision', async () => {
  const { trip } = await aliceTrip();
  await addStop({ tripId: trip.id, expectedRevision: 1, placeId: 'p1', day: 1, visitMinutes: 60 });
  fake.seed(`tripShares/${trip.id}`, { tripId: trip.id, viewerIds: ['bob'] });

  fake.uid = 'bob';
  await rejectsWith(deleteTrip({ tripId: trip.id, expectedRevision: 2 }), 'permission-denied');
  fake.uid = 'alice';
  await rejectsWith(deleteTrip({ tripId: trip.id, expectedRevision: 1 }), 'aborted');
  expect(fake.all('tripStops')).toHaveLength(1);

  await expect(deleteTrip({ tripId: trip.id, expectedRevision: 2 })).resolves.toEqual({
    deleted: true,
  });
  expect(fake.get(`trips/${trip.id}`)).toBeUndefined();
  expect(fake.get(`tripShares/${trip.id}`)).toBeUndefined();
  expect(fake.all('tripStops')).toHaveLength(0);
  await expect(deleteTrip({ tripId: trip.id, expectedRevision: 2 })).resolves.toEqual({
    deleted: true,
  });
});

describe('setTripArchived', () => {
  it('archives a trip, keeps its plan, and lists it as archived', async () => {
    const view = await aliceTrip();
    const withStop = (
      await addStop({
        tripId: view.trip.id,
        expectedRevision: view.trip.revision,
        placeId: 'p1',
        day: 1,
        visitMinutes: 60,
      })
    ).trip;
    const { trip } = await setTripArchived({ tripId: view.trip.id, archived: true });
    expect(trip.trip.archivedAt).toEqual(expect.any(String));
    expect(trip.trip.revision).toBe(withStop.trip.revision + 1);
    expect(trip.stops.map((s) => s.placeId)).toEqual(['p1']);
    const { trips } = await listTrips({});
    expect(trips[0]).toMatchObject({ id: view.trip.id, archivedAt: trip.trip.archivedAt });
  });

  it('brings an archived trip back, and an active trip lists no archivedAt', async () => {
    const view = await aliceTrip();
    await setTripArchived({ tripId: view.trip.id, archived: true });
    const { trip } = await setTripArchived({ tripId: view.trip.id, archived: false });
    expect(trip.trip.archivedAt ?? null).toBeNull();
    expect(fake.get(`trips/${view.trip.id}`)).not.toHaveProperty('archivedAt');
    const { trips } = await listTrips({});
    expect(trips[0]).not.toHaveProperty('archivedAt');
  });

  it('changes nothing when the trip is already in the requested state', async () => {
    const view = await aliceTrip();
    const { trip } = await setTripArchived({ tripId: view.trip.id, archived: false });
    expect(trip.trip.revision).toBe(view.trip.revision);
    const first = await setTripArchived({ tripId: view.trip.id, archived: true });
    const again = await setTripArchived({ tripId: view.trip.id, archived: true });
    expect(again.trip.trip.revision).toBe(first.trip.trip.revision);
    expect(again.trip.trip.archivedAt).toBe(first.trip.trip.archivedAt);
  });

  it('lets only the owner archive, and rejects bad input', async () => {
    const view = await aliceTrip();
    fake.uid = 'bob';
    await rejectsWith(setTripArchived({ tripId: view.trip.id, archived: true }), 'not-found');
    fake.uid = 'alice';
    await rejectsWith(
      setTripArchived({ tripId: view.trip.id, archived: 'yes' as unknown as boolean }),
      'invalid-argument',
    );
    await rejectsWith(setTripArchived({ tripId: '', archived: true }), 'invalid-argument');
    await rejectsWith(setTripArchived({ tripId: 'nope', archived: true }), 'not-found');
  });
});

describe('candidates', () => {
  it('adds a candidate, raising the revision, and ignores a repeat', async () => {
    const view = await aliceTrip();
    const added = await addCandidate({ tripId: view.trip.id, placeId: 'p1' });
    expect(added.trip.trip.revision).toBe(2);
    expect(added.trip.candidates.map((p) => p.name)).toEqual(['Place 1']);

    const again = await addCandidate({ tripId: view.trip.id, placeId: 'p1' });
    expect(again.trip.trip.revision).toBe(2);
    expect(again.trip.trip.candidatePlaceIds).toEqual(['p1']);
  });
  it('refuses a place that is not in the catalog', async () => {
    const view = await aliceTrip();
    await rejectsWith(addCandidate({ tripId: view.trip.id, placeId: 'nope' }), 'not-found');
    expect(fake.get(`trips/${view.trip.id}`)?.revision).toBe(1);
  });
  it('removes a candidate', async () => {
    const view = await aliceTrip();
    await addCandidate({ tripId: view.trip.id, placeId: 'p1' });
    const removed = await removeCandidate({ tripId: view.trip.id, placeId: 'p1' });
    expect(removed.trip.candidates).toEqual([]);
    expect(removed.trip.trip.revision).toBe(3);
  });
  it("refuses changes to someone else's trip", async () => {
    const view = await aliceTrip();
    fake.seed(`tripShares/${view.trip.id}`, { tripId: view.trip.id, viewerIds: ['bob'] });
    fake.uid = 'bob';
    await rejectsWith(addCandidate({ tripId: view.trip.id, placeId: 'p1' }), 'permission-denied');
  });
  it('shows a scheduled candidate as a stop, not a candidate', async () => {
    const view = await aliceTrip();
    await addCandidate({ tripId: view.trip.id, placeId: 'p1' });
    const { trip } = await addStop({
      tripId: view.trip.id,
      expectedRevision: 2,
      placeId: 'p1',
      day: 1,
      visitMinutes: 45,
    });
    expect(trip.candidates).toEqual([]);
    expect(trip.stops.map((s) => s.place?.name)).toEqual(['Place 1']);

    const afterRemove = await removeStop({
      tripId: view.trip.id,
      expectedRevision: 3,
      stopId: trip.stops[0].id,
    });
    expect(afterRemove.trip.candidates.map((p) => p.id)).toEqual(['p1']);
  });
});

describe('stops (revision service)', () => {
  async function tripWithStops(placeIds: string[], day = 1) {
    const view = await aliceTrip();
    let current = view;
    for (const placeId of placeIds) {
      current = (
        await addStop({
          tripId: view.trip.id,
          expectedRevision: current.trip.revision,
          placeId,
          day,
          visitMinutes: 60,
        })
      ).trip;
    }
    return current;
  }

  it('adds stops in order, raising the revision each time', async () => {
    const trip = await tripWithStops(['p1', 'p2', 'p3']);
    expect(trip.trip.revision).toBe(4);
    expect(trip.stops.map((s) => [s.place?.id, s.day, s.order])).toEqual([
      ['p1', 1, 1],
      ['p2', 1, 2],
      ['p3', 1, 3],
    ]);
    expect(trip.stops[0].walkingMinutesFromPrevious).toBeNull();
  });
  it('inserts at the front and shifts the others', async () => {
    const trip = await tripWithStops(['p1', 'p2']);
    const { trip: after } = await addStop({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      placeId: 'p3',
      day: 1,
      order: 1,
      visitMinutes: 30,
    });
    expect(after.stops.map((s) => s.placeId)).toEqual(['p3', 'p1', 'p2']);
    expect(after.stops.map((s) => s.order)).toEqual([1, 2, 3]);
  });
  it('refuses a stale edit and changes nothing', async () => {
    const trip = await tripWithStops(['p1']);
    const before = fake.all('tripStops');
    await rejectsWith(
      addStop({
        tripId: trip.trip.id,
        expectedRevision: 1,
        placeId: 'p2',
        day: 1,
        visitMinutes: 60,
      }),
      'aborted',
    );
    expect(fake.all('tripStops')).toEqual(before);
    expect(fake.get(`trips/${trip.trip.id}`)?.revision).toBe(2);
  });
  it('refuses a sixth stop in a day', async () => {
    const trip = await tripWithStops(['p1', 'p2', 'p3', 'p4', 'p5']);
    await rejectsWith(
      addStop({
        tripId: trip.trip.id,
        expectedRevision: trip.trip.revision,
        placeId: 'p6',
        day: 1,
        visitMinutes: 60,
      }),
      'invalid-argument',
    );
  });
  it('refuses a day after the trip ends and a place not in the catalog', async () => {
    const trip = await tripWithStops([]);
    const base = { tripId: trip.trip.id, expectedRevision: 1, visitMinutes: 60 };
    await rejectsWith(addStop({ ...base, placeId: 'p1', day: 4 }), 'invalid-argument');
    await rejectsWith(addStop({ ...base, placeId: 'nope', day: 1 }), 'not-found');
    expect(fake.all('tripStops')).toEqual([]);
  });
  it('moves a stop to another day and renumbers both days', async () => {
    const trip = await tripWithStops(['p1', 'p2', 'p3']);
    const moving = trip.stops[0];
    const { trip: after } = await moveStop({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      stopId: moving.id,
      day: 2,
      order: 1,
    });
    expect(after.trip.revision).toBe(trip.trip.revision + 1);
    expect(after.stops.map((s) => [s.placeId, s.day, s.order])).toEqual([
      ['p2', 1, 1],
      ['p3', 1, 2],
      ['p1', 2, 1],
    ]);
  });
  it('keeps the revision when a move changes nothing', async () => {
    const trip = await tripWithStops(['p1', 'p2']);
    const { trip: after } = await moveStop({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      stopId: trip.stops[1].id,
      day: 1,
      order: 2,
    });
    expect(after.trip.revision).toBe(trip.trip.revision);
  });
  it('removes a stop and closes the gap', async () => {
    const trip = await tripWithStops(['p1', 'p2', 'p3']);
    const { trip: after } = await removeStop({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      stopId: trip.stops[1].id,
    });
    expect(after.stops.map((s) => [s.placeId, s.order])).toEqual([
      ['p1', 1],
      ['p3', 2],
    ]);
    expect(fake.all('tripStops')).toHaveLength(2);
  });
  it('answers not-found for a stop that is not in the trip', async () => {
    const trip = await tripWithStops(['p1']);
    await rejectsWith(
      removeStop({ tripId: trip.trip.id, expectedRevision: trip.trip.revision, stopId: 'gone' }),
      'not-found',
    );
  });
  it("refuses stop changes on someone else's trip", async () => {
    const trip = await tripWithStops(['p1']);
    fake.seed(`tripShares/${trip.trip.id}`, { tripId: trip.trip.id, viewerIds: ['bob'] });
    fake.uid = 'bob';
    await rejectsWith(
      removeStop({
        tripId: trip.trip.id,
        expectedRevision: trip.trip.revision,
        stopId: trip.stops[0].id,
      }),
      'permission-denied',
    );
  });
  it('fills a 3-day trip to the limit in one go', async () => {
    const view = await aliceTrip();
    for (let i = 8; i <= 16; i += 1) fake.seed(`places/p${i}`, place(`p${i}`, `Place ${i}`));
    let current = view;
    for (let i = 0; i < 15; i += 1) {
      current = (
        await addStop({
          tripId: view.trip.id,
          expectedRevision: current.trip.revision,
          placeId: `p${i + 1}`,
          day: 1 + Math.floor(i / 5),
          visitMinutes: 30,
        })
      ).trip;
    }
    expect(current.stops).toHaveLength(15);
    expect(current.trip.revision).toBe(16);
  });
  it('adds a stop with a start time, and refuses one that runs past midnight', async () => {
    const view = await aliceTrip();
    const base = { tripId: view.trip.id, expectedRevision: 1, placeId: 'p1', day: 1 };
    await rejectsWith(
      addStop({ ...base, startTime: '23:30', visitMinutes: 60 }),
      'invalid-argument',
    );
    const { trip } = await addStop({ ...base, startTime: '13:00', visitMinutes: 90 });
    expect(trip.stops[0]).toMatchObject({ startTime: '13:00', visitMinutes: 90 });
  });
  it('sets, changes, and clears a stop time', async () => {
    const trip = await tripWithStops(['p1']);
    const stopId = trip.stops[0].id;
    const { trip: timed } = await updateStopTime({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      stopId,
      startTime: '13:00',
      visitMinutes: 90,
    });
    expect(timed.trip.revision).toBe(trip.trip.revision + 1);
    expect(timed.stops[0]).toMatchObject({ startTime: '13:00', visitMinutes: 90 });

    const { trip: cleared } = await updateStopTime({
      tripId: trip.trip.id,
      expectedRevision: timed.trip.revision,
      stopId,
      startTime: null,
      visitMinutes: 90,
    });
    expect(cleared.stops[0]).toMatchObject({ startTime: null, visitMinutes: 90 });
  });
  it('keeps the revision when the time is unchanged', async () => {
    const trip = await tripWithStops(['p1']);
    const { trip: after } = await updateStopTime({
      tripId: trip.trip.id,
      expectedRevision: trip.trip.revision,
      stopId: trip.stops[0].id,
      startTime: null,
      visitMinutes: 60,
    });
    expect(after.trip.revision).toBe(trip.trip.revision);
  });
  it('refuses a bad time, a visit past midnight, and a stale revision', async () => {
    const trip = await tripWithStops(['p1']);
    const base = { tripId: trip.trip.id, stopId: trip.stops[0].id };
    const rev = trip.trip.revision;
    await rejectsWith(
      updateStopTime({ ...base, expectedRevision: rev, startTime: '1pm', visitMinutes: 60 }),
      'invalid-argument',
    );
    await rejectsWith(
      updateStopTime({ ...base, expectedRevision: rev, startTime: '23:30', visitMinutes: 60 }),
      'invalid-argument',
    );
    await rejectsWith(
      updateStopTime({ ...base, expectedRevision: rev - 1, startTime: '13:00', visitMinutes: 60 }),
      'aborted',
    );
    expect(fake.all('tripStops')[0]).toMatchObject({ startTime: null, visitMinutes: 60 });
  });
});
