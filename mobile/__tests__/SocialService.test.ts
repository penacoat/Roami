// Runs the real SocialService and ModerationService, with their repositories,
// against the in-memory Firestore, which mimics the likes, comments and
// reports rules in firestore.rules.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { reportContent } from '../src/services/ModerationService';
import {
  addComment,
  deleteComment,
  getLikes,
  likeRecommendation,
  listComments,
  unlikeRecommendation,
} from '../src/services/SocialService';
import { fake } from '../test-utils/fakeFirestore';

jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore').firestoreModule);
jest.mock('../src/repositories/firestore', () => ({ db: {} }));
jest.mock('../src/auth/AuthService', () => {
  const { fake: f } = require('../test-utils/fakeFirestore');
  return { getCurrentUserId: () => f.uid };
});

function seedPlace(id: string) {
  fake.seed(`places/${id}`, {
    id,
    name: `Place ${id}`,
    city: 'Seattle',
    latitude: 47.6,
    longitude: -122.3,
    category: 'museum',
    openingHours: null,
    missingFields: ['openingHours'],
    source: { provider: 'manual', providerId: null, retrievedAt: '2026-10-01T12:00:00Z' },
    updatedAt: '2026-10-01T12:00:00Z',
  });
}

function seedRec(id: string, moderationStatus = 'active') {
  fake.seed(`recommendations/${id}`, {
    id,
    authorId: 'u-maya',
    placeId: 'p-sam',
    description: 'Great museum',
    tags: ['art'],
    visitDate: null,
    sourceLinks: [],
    moderationStatus,
    createdAt: '2026-10-01T12:00:00Z',
  });
}

function seedUser(id: string, name: string, username?: string) {
  fake.seed(`users/${id}`, {
    id,
    name,
    bio: '',
    interests: [],
    createdAt: '',
    ...(username ? { username } : {}),
  });
}

beforeEach(() => {
  fake.reset();
  fake.uid = 'u-me';
  seedUser('u-me', 'Banara', 'banara');
  seedUser('u-maya', 'Maya', 'maya');
  seedPlace('p-sam');
  seedPlace('p-cafe');
  seedRec('r1');
  seedRec('r-hidden', 'hidden');
});

describe('likes', () => {
  it('likes once per person, counts everyone, and unlikes', async () => {
    await likeRecommendation({ recommendationId: 'r1' });
    await likeRecommendation({ recommendationId: 'r1' }); // second like is a no-op
    fake.uid = 'u-maya';
    await likeRecommendation({ recommendationId: 'r1' });

    expect(fake.get('likes/u-me_r1')).toMatchObject({ userId: 'u-me', recommendationId: 'r1' });
    await expect(getLikes({ recommendationIds: ['r1'] })).resolves.toEqual({
      likes: { r1: { count: 2, likedByMe: true } },
    });

    fake.uid = 'u-me';
    await unlikeRecommendation({ recommendationId: 'r1' });
    await unlikeRecommendation({ recommendationId: 'r1' }); // nothing to remove: still fine
    await expect(getLikes({ recommendationIds: ['r1', 'r1', 'r-none'] })).resolves.toEqual({
      likes: { r1: { count: 1, likedByMe: false }, 'r-none': { count: 0, likedByMe: false } },
    });
  });

  it('refuses hidden or missing recommendations', async () => {
    await expect(likeRecommendation({ recommendationId: 'r-hidden' })).rejects.toMatchObject({
      code: 'not-found',
    });
    await expect(likeRecommendation({ recommendationId: 'nope' })).rejects.toMatchObject({
      code: 'not-found',
    });
    expect(fake.all('likes')).toEqual([]);
  });

  it('validates input and requires sign-in', async () => {
    await expect(likeRecommendation({ recommendationId: ' ' })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    const tooMany = Array.from({ length: 51 }, (_, i) => `r${i}`);
    await expect(getLikes({ recommendationIds: tooMany })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    fake.uid = null;
    await expect(getLikes({ recommendationIds: ['r1'] })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });
});

describe('comments', () => {
  it('adds a comment and a reply, and lists them oldest first with authors', async () => {
    const { comment: question } = await addComment({
      targetType: 'recommendation',
      targetId: 'r1',
      text: '  Is it busy on weekends?  ',
      isQuestion: true,
    });
    expect(question).toMatchObject({
      text: 'Is it busy on weekends?',
      isQuestion: true,
      parentCommentId: null,
      author: { id: 'u-me', name: 'Banara', username: 'banara' },
      isMine: true,
    });

    fake.uid = 'u-maya';
    await addComment({
      targetType: 'recommendation',
      targetId: 'r1',
      text: 'Try the cafe next door instead.',
      parentCommentId: question.id,
      replyPlaceId: 'p-cafe',
    });

    const { comments } = await listComments({ targetType: 'recommendation', targetId: 'r1' });
    expect(comments.map((c) => c.text)).toEqual([
      'Is it busy on weekends?',
      'Try the cafe next door instead.',
    ]);
    expect(comments[0]).toMatchObject({ isMine: false });
    expect(comments[1]).toMatchObject({
      parentCommentId: question.id,
      replyPlace: { id: 'p-cafe', name: 'Place p-cafe' },
      author: { id: 'u-maya', name: 'Maya', username: 'maya' },
      isMine: true,
    });
  });

  it('works on places, and leaves out hidden comments', async () => {
    await addComment({ targetType: 'place', targetId: 'p-sam', text: 'Free on Thursdays?' });
    fake.seed('comments/hidden', {
      id: 'hidden',
      authorId: 'u-maya',
      targetType: 'place',
      targetId: 'p-sam',
      text: 'spam',
      parentCommentId: null,
      isQuestion: false,
      replyPlaceId: null,
      moderationStatus: 'hidden',
      createdAt: '2026-10-01T00:00:00Z',
    });
    const { comments } = await listComments({ targetType: 'place', targetId: 'p-sam' });
    expect(comments.map((c) => c.text)).toEqual(['Free on Thursdays?']);
  });

  it('rejects bad text and things that do not exist', async () => {
    const base = { targetType: 'recommendation' as const, targetId: 'r1' };
    for (const text of ['', '   ', 'x'.repeat(2001)]) {
      await expect(addComment({ ...base, text })).rejects.toMatchObject({
        code: 'invalid-argument',
      });
    }
    await expect(
      addComment({ targetType: 'recommendation', targetId: 'r-hidden', text: 'Hi' }),
    ).rejects.toMatchObject({ code: 'not-found' });
    await expect(
      addComment({ targetType: 'place', targetId: 'p-none', text: 'Hi' }),
    ).rejects.toMatchObject({ code: 'not-found' });
    await expect(
      addComment({ ...base, text: 'Hi', parentCommentId: 'c-none' }),
    ).rejects.toMatchObject({ code: 'not-found' });
    await expect(addComment({ ...base, text: 'Hi', replyPlaceId: 'p-none' })).rejects.toMatchObject(
      { code: 'not-found' },
    );
    expect(fake.all('comments')).toEqual([]);
  });

  it('only replies to a comment on the same recommendation or place', async () => {
    const { comment } = await addComment({ targetType: 'place', targetId: 'p-sam', text: 'Hi' });
    await expect(
      addComment({
        targetType: 'recommendation',
        targetId: 'r1',
        text: 'Reply',
        parentCommentId: comment.id,
      }),
    ).rejects.toMatchObject({ code: 'not-found' });
  });

  it('deletes only your own comments', async () => {
    const { comment } = await addComment({ targetType: 'place', targetId: 'p-sam', text: 'Mine' });
    fake.uid = 'u-maya';
    await expect(deleteComment({ commentId: comment.id })).rejects.toMatchObject({
      code: 'permission-denied',
    });
    fake.uid = 'u-me';
    await expect(deleteComment({ commentId: comment.id })).resolves.toEqual({ deleted: true });
    await expect(deleteComment({ commentId: comment.id })).rejects.toMatchObject({
      code: 'not-found',
    });
  });
});

describe('reportContent', () => {
  it('files an open report as the signed-in user', async () => {
    await expect(
      reportContent({ contentType: 'recommendation', contentId: 'r1', reason: '  Spam  ' }),
    ).resolves.toEqual({ reported: true });
    const [report] = fake.all('reports');
    expect(report).toMatchObject({
      reporterId: 'u-me',
      contentType: 'recommendation',
      contentId: 'r1',
      reason: 'Spam',
      status: 'open',
      reviewedBy: null,
    });
  });

  it('validates the type, the reason, and self-reports', async () => {
    const bad = [
      { contentType: 'trip', contentId: 't1', reason: 'x' },
      { contentType: 'comment', contentId: ' ', reason: 'x' },
      { contentType: 'comment', contentId: 'c1', reason: '  ' },
      { contentType: 'comment', contentId: 'c1', reason: 'x'.repeat(501) },
      { contentType: 'user', contentId: 'u-me', reason: 'me' },
    ];
    for (const request of bad) {
      await expect(
        reportContent(request as Parameters<typeof reportContent>[0]),
      ).rejects.toMatchObject({ code: 'invalid-argument' });
    }
    expect(fake.all('reports')).toEqual([]);
  });

  it('requires sign-in', async () => {
    fake.uid = null;
    await expect(
      reportContent({ contentType: 'user', contentId: 'u-maya', reason: 'Rude' }),
    ).rejects.toMatchObject({ code: 'unauthenticated' });
  });
});
