import type { Comment, ModerationStatus } from '@roami/shared';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';

import { db } from './firestore';

// Matches COLLECTIONS.comments in shared/src/models.ts.
const COMMENTS = 'comments';

const STATUSES: ModerationStatus[] = ['active', 'hidden', 'removed'];

function toComment(id: string, data: DocumentData): Comment {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    targetType: data.targetType === 'place' ? 'place' : 'recommendation',
    targetId: String(data.targetId ?? ''),
    text: String(data.text ?? ''),
    parentCommentId: typeof data.parentCommentId === 'string' ? data.parentCommentId : null,
    isQuestion: data.isQuestion === true,
    replyPlaceId: typeof data.replyPlaceId === 'string' ? data.replyPlaceId : null,
    moderationStatus: STATUSES.includes(data.moderationStatus) ? data.moderationStatus : 'removed',
    createdAt: String(data.createdAt ?? ''),
  };
}

/** Firestore-generated ID for a new comment. */
export function newCommentId(): string {
  return doc(collection(db, COMMENTS)).id;
}

/**
 * Active comments on a recommendation or place, oldest first. The query asks
 * only for active comments because the rules refuse a query that could return
 * hidden or removed ones.
 */
export async function listActiveComments(
  targetType: Comment['targetType'],
  targetId: string,
): Promise<Comment[]> {
  const snapshot = await getDocs(
    query(
      collection(db, COMMENTS),
      where('targetType', '==', targetType),
      where('targetId', '==', targetId),
      where('moderationStatus', '==', 'active'),
    ),
  );
  // Sorted here rather than with orderBy, which would need a composite index.
  return snapshot.docs
    .map((d) => toComment(d.id, d.data()))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

/**
 * The comment if the user can see it: active, or their own. Null if it doesn't
 * exist or the rules hide it.
 */
export async function getComment(id: string): Promise<Comment | null> {
  try {
    const snapshot = await getDoc(doc(db, COMMENTS, id));
    return snapshot.exists() ? toComment(snapshot.id, snapshot.data()) : null;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 'permission-denied') return null;
    throw error;
  }
}

export async function createComment(comment: Comment): Promise<void> {
  await setDoc(doc(db, COMMENTS, comment.id), { ...comment });
}

export async function deleteCommentById(id: string): Promise<void> {
  await deleteDoc(doc(db, COMMENTS, id));
}
