import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  query,
  setDoc,
  where,
} from 'firebase/firestore';

import { db } from './firestore';

// Matches COLLECTIONS.likes in shared/src/models.ts.
const LIKES = 'likes';

/** One like per user and recommendation; the rules require this ID. */
function likeId(userId: string, recommendationId: string): string {
  return `${userId}_${recommendationId}`;
}

/** Likes the recommendation. Does nothing if the user already likes it. */
export async function createLike(userId: string, recommendationId: string): Promise<void> {
  const ref = doc(db, LIKES, likeId(userId, recommendationId));
  // Likes can't be updated, so writing over an existing like would be refused.
  if ((await getDoc(ref)).exists()) return;
  await setDoc(ref, { userId, recommendationId, createdAt: new Date().toISOString() });
}

/** Removes the user's like. Does nothing if there isn't one. */
export async function deleteLike(userId: string, recommendationId: string): Promise<void> {
  await deleteDoc(doc(db, LIKES, likeId(userId, recommendationId)));
}

export async function hasLiked(userId: string, recommendationId: string): Promise<boolean> {
  return (await getDoc(doc(db, LIKES, likeId(userId, recommendationId)))).exists();
}

/** How many users like the recommendation. Counted by Firestore, without reading each like. */
export async function countLikes(recommendationId: string): Promise<number> {
  const snapshot = await getCountFromServer(
    query(collection(db, LIKES), where('recommendationId', '==', recommendationId)),
  );
  return snapshot.data().count;
}
