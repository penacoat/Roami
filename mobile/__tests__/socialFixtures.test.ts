// The preview-mode (fixture) versions of likes, comments and reports, which
// screens use when built without Firebase.
import { beforeEach, expect, it } from '@jest/globals';
import { callApi, resetFixtures } from '../src/api';

beforeEach(() => resetFixtures());

it('starts with sample like counts and toggles your like', async () => {
  const before = await callApi('getLikes', { recommendationIds: ['r1'] });
  expect(before.likes.r1).toEqual({ count: 2, likedByMe: false });
  await callApi('likeRecommendation', { recommendationId: 'r1' });
  const after = await callApi('getLikes', { recommendationIds: ['r1'] });
  expect(after.likes.r1).toEqual({ count: 3, likedByMe: true });
  await callApi('unlikeRecommendation', { recommendationId: 'r1' });
  const undone = await callApi('getLikes', { recommendationIds: ['r1'] });
  expect(undone.likes.r1).toEqual({ count: 2, likedByMe: false });
});

it('lists the sample thread, adds a reply, and deletes only your own', async () => {
  const { comments } = await callApi('listComments', {
    targetType: 'recommendation',
    targetId: 'r1',
  });
  expect(comments.map((c) => c.id)).toEqual(['c1', 'c2']);
  const { comment } = await callApi('addComment', {
    targetType: 'recommendation',
    targetId: 'r1',
    text: 'Thanks!',
    parentCommentId: 'c2',
  });
  expect(comment).toMatchObject({ isMine: true, parentCommentId: 'c2' });
  await expect(callApi('deleteComment', { commentId: 'c1' })).rejects.toMatchObject({
    code: 'permission-denied',
  });
  await expect(callApi('deleteComment', { commentId: comment.id })).resolves.toEqual({
    deleted: true,
  });
});

it('accepts a report', async () => {
  await expect(
    callApi('reportContent', { contentType: 'comment', contentId: 'c1', reason: 'Spam' }),
  ).resolves.toEqual({ reported: true });
});
