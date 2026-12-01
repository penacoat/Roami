import type {
  AddCommentRequest,
  AddCommentResponse,
  Comment,
  CommentView,
  DeleteCommentRequest,
  DeleteCommentResponse,
  GetLikesRequest,
  GetLikesResponse,
  LikeRecommendationRequest,
  LikeRecommendationResponse,
  ListCommentsRequest,
  ListCommentsResponse,
  PlaceSummary,
  PublicUser,
  UnlikeRecommendationResponse,
} from '@roami/shared';
import { ApiError } from '../api';
import {
  createComment,
  deleteCommentById,
  getComment,
  listActiveComments,
  newCommentId,
} from '../repositories/CommentRepository';
import { countLikes, createLike, deleteLike, hasLiked } from '../repositories/LikeRepository';
import { getPlacesByIds } from '../repositories/PlaceRepository';
import { getRecommendationsByIds } from '../repositories/RecommendationRepository';
import { getPublicUsers } from '../repositories/UserRepository';
import { UNKNOWN_AUTHOR_NAME } from './recommendationViews';
import { requireUserId } from './TripService';

// Keep in step with validComment in firestore.rules.
export const MAX_COMMENT_LENGTH = 2000;
const MAX_LIKE_LOOKUPS = 50;
const UNAVAILABLE_RECOMMENDATION = 'This recommendation is no longer available.';

function requireId(value: unknown, message: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ApiError('invalid-argument', message);
  }
  return value.trim();
}

function requireTargetType(value: unknown): Comment['targetType'] {
  if (value !== 'recommendation' && value !== 'place') {
    throw new ApiError('invalid-argument', 'Comments can be on a recommendation or a place.');
  }
  return value;
}

/** Throws not-found unless the recommendation exists and is active (not hidden or removed). */
async function requireActiveRecommendation(recommendationId: string): Promise<void> {
  const recommendation = (await getRecommendationsByIds([recommendationId])).get(recommendationId);
  if (!recommendation || recommendation.moderationStatus !== 'active') {
    throw new ApiError('not-found', UNAVAILABLE_RECOMMENDATION);
  }
}

// ---------- Likes ----------

export async function likeRecommendation(
  request: LikeRecommendationRequest,
): Promise<LikeRecommendationResponse> {
  const userId = requireUserId();
  const recommendationId = requireId(request.recommendationId, 'Choose a recommendation.');
  await requireActiveRecommendation(recommendationId);
  await createLike(userId, recommendationId);
  return { liked: true };
}

export async function unlikeRecommendation(
  request: LikeRecommendationRequest,
): Promise<UnlikeRecommendationResponse> {
  const userId = requireUserId();
  const recommendationId = requireId(request.recommendationId, 'Choose a recommendation.');
  // The rules refuse deleting a like that doesn't exist, so check first.
  if (await hasLiked(userId, recommendationId)) await deleteLike(userId, recommendationId);
  return { unliked: true };
}

export async function getLikes(request: GetLikesRequest): Promise<GetLikesResponse> {
  const userId = requireUserId();
  if (!Array.isArray(request.recommendationIds)) {
    throw new ApiError('invalid-argument', 'Choose recommendations.');
  }
  const ids = [
    ...new Set(request.recommendationIds.map((id) => requireId(id, 'Choose a recommendation.'))),
  ];
  if (ids.length > MAX_LIKE_LOOKUPS) {
    throw new ApiError(
      'invalid-argument',
      `Ask for at most ${MAX_LIKE_LOOKUPS} recommendations at a time.`,
    );
  }
  const entries = await Promise.all(
    ids.map(async (id) => {
      const [count, likedByMe] = await Promise.all([countLikes(id), hasLiked(userId, id)]);
      return [id, { count, likedByMe }] as const;
    }),
  );
  return { likes: Object.fromEntries(entries) };
}

// ---------- Comments ----------

function toCommentView(
  comment: Comment,
  myId: string,
  authors: Map<string, PublicUser>,
  places: Map<string, PlaceSummary>,
): CommentView {
  const author = authors.get(comment.authorId);
  return {
    id: comment.id,
    targetType: comment.targetType,
    targetId: comment.targetId,
    author: author
      ? {
          id: author.id,
          name: author.name,
          ...(author.username ? { username: author.username } : {}),
        }
      : { id: comment.authorId, name: UNKNOWN_AUTHOR_NAME },
    text: comment.text,
    parentCommentId: comment.parentCommentId,
    isQuestion: comment.isQuestion,
    replyPlace: comment.replyPlaceId ? (places.get(comment.replyPlaceId) ?? null) : null,
    isMine: comment.authorId === myId,
    createdAt: comment.createdAt,
  };
}

async function toCommentViews(comments: Comment[], myId: string): Promise<CommentView[]> {
  const [authors, places] = await Promise.all([
    getPublicUsers(comments.map((c) => c.authorId)),
    getPlacesByIds(comments.flatMap((c) => (c.replyPlaceId ? [c.replyPlaceId] : []))),
  ]);
  return comments.map((c) => toCommentView(c, myId, authors, places));
}

export async function listComments(request: ListCommentsRequest): Promise<ListCommentsResponse> {
  const myId = requireUserId();
  const targetType = requireTargetType(request.targetType);
  const targetId = requireId(request.targetId, 'Choose what to show comments for.');
  const comments = await listActiveComments(targetType, targetId);
  return { comments: await toCommentViews(comments, myId) };
}

export async function addComment(request: AddCommentRequest): Promise<AddCommentResponse> {
  const authorId = requireUserId();
  const targetType = requireTargetType(request.targetType);
  const targetId = requireId(request.targetId, 'Choose what to comment on.');
  if (typeof request.text !== 'string' || request.text.trim().length === 0) {
    throw new ApiError('invalid-argument', 'Write a comment first.');
  }
  const text = request.text.trim();
  if (text.length > MAX_COMMENT_LENGTH) {
    throw new ApiError(
      'invalid-argument',
      `Comments can be at most ${MAX_COMMENT_LENGTH} characters.`,
    );
  }
  const parentCommentId =
    request.parentCommentId == null
      ? null
      : requireId(request.parentCommentId, 'Choose a comment to reply to.');
  const replyPlaceId =
    request.replyPlaceId == null ? null : requireId(request.replyPlaceId, 'Choose a place.');
  if (request.isQuestion !== undefined && typeof request.isQuestion !== 'boolean') {
    throw new ApiError('invalid-argument', 'isQuestion must be true or false.');
  }

  // Check everything the comment points to, so the user gets a clear message
  // rather than a rules rejection.
  if (targetType === 'recommendation') {
    await requireActiveRecommendation(targetId);
  } else if (!(await getPlacesByIds([targetId])).has(targetId)) {
    throw new ApiError('not-found', 'This place is no longer available.');
  }
  if (parentCommentId) {
    const parent = await getComment(parentCommentId);
    if (
      !parent ||
      parent.moderationStatus !== 'active' ||
      parent.targetType !== targetType ||
      parent.targetId !== targetId
    ) {
      throw new ApiError('not-found', 'The comment you are replying to is no longer available.');
    }
  }
  if (replyPlaceId && !(await getPlacesByIds([replyPlaceId])).has(replyPlaceId)) {
    throw new ApiError('not-found', 'The place in your reply is no longer available.');
  }

  const comment: Comment = {
    id: newCommentId(),
    authorId,
    targetType,
    targetId,
    text,
    parentCommentId,
    isQuestion: request.isQuestion ?? false,
    replyPlaceId,
    moderationStatus: 'active',
    createdAt: new Date().toISOString(),
  };
  await createComment(comment);
  const [view] = await toCommentViews([comment], authorId);
  return { comment: view! };
}

export async function deleteComment(request: DeleteCommentRequest): Promise<DeleteCommentResponse> {
  const userId = requireUserId();
  const commentId = requireId(request.commentId, 'Choose a comment.');
  const comment = await getComment(commentId);
  if (!comment) throw new ApiError('not-found', 'This comment no longer exists.');
  if (comment.authorId !== userId) {
    throw new ApiError('permission-denied', 'You can only delete your own comments.');
  }
  await deleteCommentById(commentId);
  return { deleted: true };
}
