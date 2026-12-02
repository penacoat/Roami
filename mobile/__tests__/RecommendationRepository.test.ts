import { beforeEach, expect, it, jest } from '@jest/globals';

import * as repository from '../src/repositories/RecommendationRepository';
import { fake, firestoreModule } from '../test-utils/fakeFirestore';

jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore').firestoreModule);
jest.mock('../src/repositories/firestore', () => ({ db: {} }));

beforeEach(() => {
  jest.restoreAllMocks();
  fake.reset();
  fake.uid = 'alice';
  fake.seed('recommendations/alice-active', {
    id: 'alice-active',
    authorId: 'alice',
    placeId: 'p1',
    description: 'Active',
    tags: [],
    visitDate: null,
    sourceLinks: [],
    moderationStatus: 'active',
    createdAt: '2026-10-30T12:00:00Z',
  });
  fake.seed('recommendations/alice-removed', {
    id: 'alice-removed',
    authorId: 'alice',
    placeId: 'p1',
    description: 'Removed',
    tags: [],
    visitDate: null,
    sourceLinks: [],
    moderationStatus: 'removed',
    createdAt: '2026-10-29T12:00:00Z',
  });
  fake.seed('recommendations/bob-active', {
    id: 'bob-active',
    authorId: 'bob',
    placeId: 'p1',
    description: 'Someone else’s',
    tags: [],
    visitDate: null,
    sourceLinks: [],
    moderationStatus: 'active',
    createdAt: '2026-10-31T12:00:00Z',
  });
});

it('queries by exactly authorId so the owner can list all their postcards', async () => {
  const getDocs = jest.spyOn(firestoreModule, 'getDocs');

  const recommendations = await repository.listByAuthor('alice');

  expect(recommendations.map((recommendation) => recommendation.id).sort()).toEqual([
    'alice-active',
    'alice-removed',
  ]);
  expect(getDocs.mock.calls[0]?.[0]).toMatchObject({
    collection: 'recommendations',
    filters: [{ field: 'authorId', op: '==', value: 'alice' }],
  });
});

it('queries another author with both author and active-status filters', async () => {
  const getDocs = jest.spyOn(firestoreModule, 'getDocs');
  const recommendations = await repository.listActiveByAuthor('alice');
  expect(recommendations.map((item) => item.id)).toEqual(['alice-active']);
  expect(getDocs.mock.calls[0]?.[0]).toMatchObject({
    collection: 'recommendations',
    filters: [
      { field: 'authorId', op: '==', value: 'alice' },
      { field: 'moderationStatus', op: '==', value: 'active' },
    ],
  });
});
