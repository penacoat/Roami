import type { PublicUser } from '@roami/shared';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  where,
  type DocumentData,
} from 'firebase/firestore';

import { db } from './firestore';

// Match COLLECTIONS.users and COLLECTIONS.usernames in shared/src/models.ts.
const USERS = 'users';
const USERNAMES = 'usernames';

/** The profile fields a user can set. The rules reject anything else (such as email). */
export interface ProfileFields {
  name: string;
  bio: string;
  interests: string[];
}

function toPublicUser(id: string, data: DocumentData): PublicUser {
  const user: PublicUser = {
    id,
    name: String(data.name ?? ''),
    bio: typeof data.bio === 'string' ? data.bio : '',
    interests: Array.isArray(data.interests) ? data.interests.map(String) : [],
  };
  if (typeof data.username === 'string' && data.username.length > 0) {
    user.username = data.username;
  }
  return user;
}

/**
 * Display names for these users, keyed by ID. Users without a profile document
 * are left out.
 */
export async function getUserNames(userIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(userIds)].filter((id) => id.length > 0);
  const snapshots = await Promise.all(unique.map((id) => getDoc(doc(db, USERS, id))));
  const names = new Map<string, string>();
  for (const snapshot of snapshots) {
    const name = snapshot.exists() ? snapshot.data().name : undefined;
    if (typeof name === 'string' && name.length > 0) names.set(snapshot.id, name);
  }
  return names;
}

/** Public profiles for these users, keyed by ID. Users without a profile are left out. */
export async function getPublicUsers(userIds: string[]): Promise<Map<string, PublicUser>> {
  const unique = [...new Set(userIds)].filter((id) => id.length > 0);
  const snapshots = await Promise.all(unique.map((id) => getDoc(doc(db, USERS, id))));
  const users = new Map<string, PublicUser>();
  for (const snapshot of snapshots) {
    if (snapshot.exists()) users.set(snapshot.id, toPublicUser(snapshot.id, snapshot.data()));
  }
  return users;
}

export async function getProfileById(userId: string): Promise<PublicUser | null> {
  const snapshot = await getDoc(doc(db, USERS, userId));
  return snapshot.exists() ? toPublicUser(snapshot.id, snapshot.data()) : null;
}

/**
 * Creates the profile if it doesn't exist yet. Runs in a transaction so two
 * calls at once (sign-up and app start, say) can't both create it.
 */
export async function createProfileIfMissing(
  userId: string,
  fields: ProfileFields,
  createdAt: string,
): Promise<{ profile: PublicUser; created: boolean }> {
  const ref = doc(db, USERS, userId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists()) {
      return { profile: toPublicUser(snapshot.id, snapshot.data()), created: false };
    }
    transaction.set(ref, { id: userId, ...fields, createdAt });
    return { profile: { id: userId, ...fields }, created: true };
  });
}

/** The whole profile document, as the rules expect it. Keeps the username if there is one. */
function profileDocument(userId: string, profile: PublicUser, createdAt: string): DocumentData {
  const data: DocumentData = {
    id: userId,
    name: profile.name,
    bio: profile.bio,
    interests: profile.interests,
    createdAt,
  };
  if (profile.username) data.username = profile.username;
  return data;
}

/**
 * Changes some profile fields and returns the saved profile, or null if the
 * profile doesn't exist. Writes the whole document so id, createdAt and
 * username are kept exactly as they were, which the rules require.
 */
export async function updateProfileFields(
  userId: string,
  changes: Partial<ProfileFields>,
): Promise<PublicUser | null> {
  const ref = doc(db, USERS, userId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    const next: PublicUser = { ...toPublicUser(snapshot.id, data), ...changes };
    transaction.set(ref, profileDocument(userId, next, String(data.createdAt ?? '')));
    return next;
  });
}

export type ClaimUsernameResult =
  { status: 'ok'; profile: PublicUser } | { status: 'taken' } | { status: 'no-profile' };

/**
 * Gives the user this username: claims usernames/{username}, puts it on the
 * profile, and frees the user's old username, all in one transaction. The
 * username must already be cleaned (lowercase, valid characters).
 */
export async function claimUsername(
  userId: string,
  username: string,
): Promise<ClaimUsernameResult> {
  const profileRef = doc(db, USERS, userId);
  const claimRef = doc(db, USERNAMES, username);
  return runTransaction(db, async (transaction): Promise<ClaimUsernameResult> => {
    const profileSnapshot = await transaction.get(profileRef);
    const claimSnapshot = await transaction.get(claimRef);
    if (!profileSnapshot.exists()) return { status: 'no-profile' };

    const data = profileSnapshot.data();
    const current = toPublicUser(profileSnapshot.id, data);
    const claimOwner = claimSnapshot.exists() ? claimSnapshot.data().uid : undefined;
    if (claimOwner !== undefined && claimOwner !== userId) return { status: 'taken' };
    if (current.username === username && claimOwner === userId) {
      return { status: 'ok', profile: current };
    }

    const next: PublicUser = { ...current, username };
    if (claimOwner === undefined) transaction.set(claimRef, { uid: userId });
    transaction.set(profileRef, profileDocument(userId, next, String(data.createdAt ?? '')));
    if (current.username && current.username !== username) {
      transaction.delete(doc(db, USERNAMES, current.username));
    }
    return { status: 'ok', profile: next };
  });
}

/**
 * Users whose username starts with the prefix, in alphabetical order. Uses
 * the automatic single-field index on username, so no composite index is needed.
 * Profiles without a username never match.
 */
export async function searchUsersByUsernamePrefix(
  prefix: string,
  max: number,
): Promise<PublicUser[]> {
  const snapshot = await getDocs(
    query(
      collection(db, USERS),
      where('username', '>=', prefix),
      where('username', '<=', `${prefix}`),
      orderBy('username'),
      limit(max),
    ),
  );
  return snapshot.docs.map((d) => toPublicUser(d.id, d.data()));
}
