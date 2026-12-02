// Recommendation creation against an in-memory Firestore that mimics its rules.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { CreateRecommendationRequest } from '@roami/shared';

import { ApiError } from '../src/api';
import * as recommendationRepository from '../src/repositories/RecommendationRepository';
import {
  createRecommendation,
  deleteRecommendation,
  listMyRecommendations,
  listRecommendationsByAuthor,
} from '../src/services/RecommendationService';
import { fake } from '../test-utils/fakeFirestore';

jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore').firestoreModule);
jest.mock('../src/repositories/firestore', () => ({ db: {} }));
jest.mock('../src/auth/AuthService', () => ({
  getCurrentUserId: () => require('../test-utils/fakeFirestore').fake.uid,
}));

const request: CreateRecommendationRequest = {
  placeId: 'p-cafe',
  description: '  A quiet cafe with excellent coffee. ',
  tags: ['coffee', 'quiet'],
  visitDate: '2026-10-30',
  sourceLinks: ['https://example.com/post'],
};

function seedPlace(id: string) {
  fake.seed(`places/${id}`, {
    id,
    name: 'Cafe',
    city: 'Seattle',
    latitude: 47.6,
    longitude: -122.3,
    category: 'cafe',
    openingHours: null,
    missingFields: ['openingHours'],
    source: { provider: 'manual', providerId: null, retrievedAt: '2026-10-01T12:00:00Z' },
    updatedAt: '2026-10-01T12:00:00Z',
  });
}

function seedRecommendation(id: string, authorId: string, createdAt: string) {
  fake.seed(`recommendations/${id}`, {
    id,
    authorId,
    placeId: 'p-cafe',
    description: `Postcard ${id}`,
    tags: ['coffee'],
    visitDate: null,
    sourceLinks: [],
    moderationStatus: 'active',
    createdAt,
  });
}

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ApiError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeEach(() => {
  jest.restoreAllMocks();
  fake.reset();
  fake.uid = 'alice';
  fake.seed('users/alice', {
    id: 'alice',
    name: 'Alice',
    bio: '',
    interests: [],
    createdAt: '2026-10-01T12:00:00Z',
  });
  seedPlace('p-cafe');
});

describe('createRecommendation', () => {
  it('creates an active recommendation and returns the contract view', async () => {
    const { recommendation } = await createRecommendation(request);

    expect(recommendation).toMatchObject({
      status: 'available',
      place: { id: 'p-cafe', name: 'Cafe' },
      author: { id: 'alice', name: 'Alice' },
      description: 'A quiet cafe with excellent coffee.',
      tags: ['coffee', 'quiet'],
      visitDate: '2026-10-30',
      sourceLinks: ['https://example.com/post'],
    });
    expect(recommendation.id).toBeTruthy();
    expect(recommendation.createdAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(fake.get(`recommendations/${recommendation.id}`)).toMatchObject({
      id: recommendation.id,
      authorId: 'alice',
      placeId: 'p-cafe',
      moderationStatus: 'active',
    });
    expect(Object.keys(fake.get(`recommendations/${recommendation.id}`) ?? {}).sort()).toEqual(
      [
        'authorId',
        'createdAt',
        'description',
        'id',
        'moderationStatus',
        'placeId',
        'sourceLinks',
        'tags',
        'visitDate',
      ].sort(),
    );
  });

  it('rejects whitespace-only descriptions and malformed requests', async () => {
    await rejectsWith(
      createRecommendation({ ...request, description: ' \t ' }),
      'invalid-argument',
    );
    await rejectsWith(
      createRecommendation({
        ...request,
        tags: ['coffee', 2],
      } as unknown as CreateRecommendationRequest),
      'invalid-argument',
    );
    expect(fake.all('recommendations')).toEqual([]);
  });

  it('requires authentication', async () => {
    fake.uid = null;
    await rejectsWith(createRecommendation(request), 'unauthenticated');
    expect(fake.all('recommendations')).toEqual([]);
  });

  it('rejects a place that is not in the catalog', async () => {
    await rejectsWith(createRecommendation({ ...request, placeId: 'missing' }), 'not-found');
    expect(fake.all('recommendations')).toEqual([]);
  });

  it('does not allow a caller to spoof the author ID', async () => {
    await rejectsWith(
      createRecommendation({
        ...request,
        authorId: 'bob',
      } as unknown as CreateRecommendationRequest),
      'invalid-argument',
    );
    expect(fake.all('recommendations')).toEqual([]);
  });

  it('maps Firestore permission errors to ApiError', async () => {
    const permissionDenied = Object.assign(new Error('Rules rejected the write.'), {
      code: 'permission-denied',
    });
    jest
      .spyOn(recommendationRepository, 'createRecommendation')
      .mockRejectedValue(permissionDenied);

    await rejectsWith(createRecommendation(request), 'permission-denied');
  });
});

describe('deleteRecommendation', () => {
  it('deletes the signed-in user’s postcard', async () => {
    seedRecommendation('mine', 'alice', '2026-10-30T12:00:00Z');
    fake.seed('savedPlaces/alice_p-cafe', {
      id: 'alice_p-cafe',
      userId: 'alice',
      placeId: 'p-cafe',
      recommendationIds: ['mine'],
      personalNote: 'Keep this note',
      createdAt: '2026-10-30T12:00:00Z',
    });
    fake.seed('trips/alice-trip', { id: 'alice-trip', ownerId: 'alice', revision: 1 });
    fake.seed('tripStops/alice-stop', {
      id: 'alice-stop',
      tripId: 'alice-trip',
      recommendationIds: ['mine'],
    });

    await expect(deleteRecommendation({ recommendationId: 'mine' })).resolves.toEqual({
      deleted: true,
    });
    expect(fake.get('recommendations/mine')).toBeUndefined();
    expect(fake.get('savedPlaces/alice_p-cafe')).toBeDefined();
    expect(fake.get('tripStops/alice-stop')).toBeDefined();
  });

  it('denies deleting another user’s postcard', async () => {
    seedRecommendation('theirs', 'bob', '2026-10-30T12:00:00Z');

    await rejectsWith(deleteRecommendation({ recommendationId: 'theirs' }), 'permission-denied');
    expect(fake.get('recommendations/theirs')).toBeDefined();
  });

  it('returns not-found for a missing postcard', async () => {
    await rejectsWith(deleteRecommendation({ recommendationId: 'missing' }), 'not-found');
  });

  it('requires sign-in', async () => {
    fake.uid = null;
    await rejectsWith(deleteRecommendation({ recommendationId: 'mine' }), 'unauthenticated');
  });
});

describe('listMyRecommendations', () => {
  it('returns only the caller’s postcards, newest first, with place details', async () => {
    seedRecommendation('older', 'alice', '2026-10-29T12:00:00Z');
    seedRecommendation('newer', 'alice', '2026-10-30T12:00:00Z');
    seedRecommendation('other', 'bob', '2026-10-31T12:00:00Z');

    const { recommendations } = await listMyRecommendations({});

    expect(recommendations.map((item) => item.id)).toEqual(['newer', 'older']);
    expect(recommendations[0]).toMatchObject({
      place: { id: 'p-cafe', name: 'Cafe' },
      author: { id: 'alice', name: 'Alice' },
    });
  });

  it('requires sign-in', async () => {
    fake.uid = null;
    await rejectsWith(listMyRecommendations({}), 'unauthenticated');
  });
});

describe('listRecommendationsByAuthor', () => {
  beforeEach(() => {
    fake.seed('users/bob', { id: 'bob', name: 'Bob', bio: '', interests: [] });
  });

  it('returns only active postcards by the requested author, newest first', async () => {
    seedRecommendation('older', 'bob', '2026-10-29T12:00:00Z');
    seedRecommendation('newer', 'bob', '2026-10-30T12:00:00Z');
    seedRecommendation('other', 'alice', '2026-10-31T12:00:00Z');
    seedRecommendation('hidden', 'bob', '2026-11-01T12:00:00Z');
    seedRecommendation('removed', 'bob', '2026-11-02T12:00:00Z');
    fake.seed('recommendations/hidden', {
      ...fake.get('recommendations/hidden'),
      moderationStatus: 'hidden',
    });
    fake.seed('recommendations/removed', {
      ...fake.get('recommendations/removed'),
      moderationStatus: 'removed',
    });
    const result = await listRecommendationsByAuthor({ userId: 'bob' });
    expect(result.recommendations.map((item) => item.id)).toEqual(['newer', 'older']);
    expect(result.recommendations[0]).toMatchObject({
      place: { id: 'p-cafe', name: 'Cafe' },
      author: { id: 'bob', name: 'Bob' },
      tags: ['coffee'],
    });
  });

  it('requires an existing user and authentication', async () => {
    await rejectsWith(listRecommendationsByAuthor({ userId: 'missing' }), 'not-found');
    fake.uid = null;
    await rejectsWith(listRecommendationsByAuthor({ userId: 'bob' }), 'unauthenticated');
  });
});
