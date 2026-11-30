import type {
  EnsureProfileRequest,
  EnsureProfileResponse,
  GetProfileRequest,
  GetProfileResponse,
  SearchUsersRequest,
  SearchUsersResponse,
  SetUsernameRequest,
  SetUsernameResponse,
  UpdateProfileRequest,
  UpdateProfileResponse,
} from '@roami/shared';

import { ApiError } from '../api';
import { getCurrentUser, getCurrentUserId } from '../auth/AuthService';
import {
  claimUsername,
  createProfileIfMissing,
  getProfileById,
  searchUsersByUsernamePrefix,
  updateProfileFields,
  type ProfileFields,
} from '../repositories/UserRepository';

// These limits match validProfile in firestore.rules. Checking them here gives
// the user a clear message instead of a permission-denied error.
const MAX_NAME = 60;
const MAX_BIO = 500;
const MAX_INTERESTS = 20;
const MAX_INTEREST_LENGTH = 40;
const DEFAULT_NAME = 'Traveler';
// Matches validUsername in firestore.rules.
const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
const MAX_SEARCH_RESULTS = 20;

function requireUserId(): string {
  const userId = getCurrentUserId();
  if (!userId) throw new ApiError('unauthenticated', 'Sign in first.');
  return userId;
}

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) throw new ApiError('invalid-argument', 'Enter a name.');
  if (trimmed.length > MAX_NAME) {
    throw new ApiError('invalid-argument', `Names can be at most ${MAX_NAME} characters.`);
  }
  return trimmed;
}

function cleanBio(bio: string): string {
  const trimmed = bio.trim();
  if (trimmed.length > MAX_BIO) {
    throw new ApiError('invalid-argument', `Bios can be at most ${MAX_BIO} characters.`);
  }
  return trimmed;
}

/** Trims, drops empty entries, and removes duplicates that differ only in capitalization. */
function cleanInterests(interests: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of interests) {
    const interest = String(raw).trim();
    const key = interest.toLowerCase();
    if (interest.length === 0 || seen.has(key)) continue;
    if (interest.length > MAX_INTEREST_LENGTH) {
      throw new ApiError(
        'invalid-argument',
        `Interests can be at most ${MAX_INTEREST_LENGTH} characters.`,
      );
    }
    seen.add(key);
    result.push(interest);
  }
  if (result.length > MAX_INTERESTS) {
    throw new ApiError('invalid-argument', `Choose at most ${MAX_INTERESTS} interests.`);
  }
  return result;
}

/**
 * Call after sign-up and sign-in. Creates the profile if it doesn't exist yet,
 * named from displayName, then the account's name, then a default. Never stores
 * email. An existing profile is returned unchanged.
 */
export async function ensureProfile(request: EnsureProfileRequest): Promise<EnsureProfileResponse> {
  const user = getCurrentUser();
  if (!user) throw new ApiError('unauthenticated', 'Sign in first.');

  const candidate = request.displayName?.trim() || user.displayName?.trim() || DEFAULT_NAME;
  const fields: ProfileFields = {
    name: cleanName(candidate.slice(0, MAX_NAME)),
    bio: '',
    interests: [],
  };
  return createProfileIfMissing(user.uid, fields, new Date().toISOString());
}

export async function getProfile(request: GetProfileRequest): Promise<GetProfileResponse> {
  const myId = requireUserId();
  const userId = request.userId?.trim() || myId;
  const profile = await getProfileById(userId);
  if (!profile) {
    throw new ApiError(
      'not-found',
      userId === myId ? 'Your profile has not been created yet.' : 'No such user.',
    );
  }
  return { profile };
}

export async function updateProfile(request: UpdateProfileRequest): Promise<UpdateProfileResponse> {
  const userId = requireUserId();

  const changes: Partial<ProfileFields> = {};
  if (request.name !== undefined) changes.name = cleanName(request.name);
  if (request.bio !== undefined) changes.bio = cleanBio(request.bio);
  if (request.interests !== undefined) {
    if (!Array.isArray(request.interests)) {
      throw new ApiError('invalid-argument', 'Interests must be a list.');
    }
    changes.interests = cleanInterests(request.interests);
  }

  const profile = await updateProfileFields(userId, changes);
  if (!profile) throw new ApiError('not-found', 'Your profile has not been created yet.');
  return { profile };
}

/** Trims, drops a leading "@", and lowercases. */
function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

export async function setUsername(request: SetUsernameRequest): Promise<SetUsernameResponse> {
  const userId = requireUserId();
  if (typeof request.username !== 'string') {
    throw new ApiError('invalid-argument', 'Enter a username.');
  }
  const username = normalizeUsername(request.username);
  if (username.length === 0) throw new ApiError('invalid-argument', 'Enter a username.');
  if (!USERNAME_PATTERN.test(username)) {
    throw new ApiError(
      'invalid-argument',
      'Usernames are 3 to 20 characters: letters, numbers, and underscores.',
    );
  }

  const result = await claimUsername(userId, username);
  if (result.status === 'taken') {
    throw new ApiError('already-exists', `@${username} is taken. Try another username.`);
  }
  if (result.status === 'no-profile') {
    throw new ApiError('not-found', 'Your profile has not been created yet.');
  }
  return { profile: result.profile };
}

export async function searchUsers(request: SearchUsersRequest): Promise<SearchUsersResponse> {
  const myId = requireUserId();
  const prefix = normalizeUsername(typeof request.query === 'string' ? request.query : '');
  // Partial input is fine ("br" while typing); anything a username can't contain matches no one.
  if (prefix.length === 0 || !/^[a-z0-9_]+$/.test(prefix)) return { users: [] };

  const requested = Number.isInteger(request.limit)
    ? (request.limit as number)
    : MAX_SEARCH_RESULTS;
  const max = Math.min(Math.max(requested, 1), MAX_SEARCH_RESULTS);
  // Ask for one extra in case the signed-in user is among the matches.
  const found = await searchUsersByUsernamePrefix(prefix, max + 1);
  return { users: found.filter((user) => user.id !== myId).slice(0, max) };
}
