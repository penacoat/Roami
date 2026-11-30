// Runs the real ProfileService and UserRepository against the in-memory
// Firestore, which mimics the profile rules in firestore.rules.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  ensureProfile,
  getProfile,
  searchUsers,
  setUsername,
  updateProfile,
} from '../src/services/ProfileService';
import { fake } from '../test-utils/fakeFirestore';

jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore').firestoreModule);
jest.mock('../src/repositories/firestore', () => ({ db: {} }));

// The account's display name, which tests change. jest.mock can only refer to
// outside variables whose names start with "mock".
const mockAccount: { displayName: string | null } = { displayName: 'Banara' };
jest.mock('../src/auth/AuthService', () => {
  const { fake: f } = require('../test-utils/fakeFirestore');
  return {
    getCurrentUserId: () => f.uid,
    getCurrentUser: () =>
      f.uid ? { uid: f.uid, email: 'me@example.com', displayName: mockAccount.displayName } : null,
  };
});

beforeEach(() => {
  fake.reset();
  fake.uid = 'u-me';
  mockAccount.displayName = 'Banara';
});

describe('ensureProfile', () => {
  it('creates the profile with the requested name and never stores email', async () => {
    const result = await ensureProfile({ displayName: '  Bee  ' });

    expect(result).toEqual({
      profile: { id: 'u-me', name: 'Bee', bio: '', interests: [] },
      created: true,
    });
    const stored = fake.get('users/u-me');
    expect(stored).toMatchObject({ id: 'u-me', name: 'Bee', bio: '', interests: [] });
    expect(typeof stored?.createdAt).toBe('string');
    expect(JSON.stringify(stored)).not.toContain('me@example.com');
  });

  it("falls back to the account's name, then a default", async () => {
    await expect(ensureProfile({})).resolves.toMatchObject({ profile: { name: 'Banara' } });

    fake.reset();
    fake.uid = 'u-me';
    mockAccount.displayName = null;
    await expect(ensureProfile({})).resolves.toMatchObject({ profile: { name: 'Traveler' } });
  });

  it('leaves an existing profile unchanged', async () => {
    await ensureProfile({ displayName: 'First' });
    const before = fake.get('users/u-me');

    const again = await ensureProfile({ displayName: 'Second' });

    expect(again.created).toBe(false);
    expect(again.profile.name).toBe('First');
    expect(fake.get('users/u-me')).toEqual(before);
  });

  it('requires sign-in', async () => {
    fake.uid = null;
    await expect(ensureProfile({})).rejects.toMatchObject({ code: 'unauthenticated' });
  });
});

describe('getProfile', () => {
  beforeEach(() => {
    fake.seed('users/u-maya', {
      id: 'u-maya',
      name: 'Maya',
      bio: 'Loves live music.',
      interests: ['jazz'],
      createdAt: '2026-10-01T12:00:00Z',
    });
  });

  it('returns my profile when no userId is given', async () => {
    await ensureProfile({});
    await expect(getProfile({})).resolves.toEqual({
      profile: { id: 'u-me', name: 'Banara', bio: '', interests: [] },
    });
  });

  it('returns another user without private fields', async () => {
    const { profile } = await getProfile({ userId: 'u-maya' });
    expect(profile).toEqual({
      id: 'u-maya',
      name: 'Maya',
      bio: 'Loves live music.',
      interests: ['jazz'],
    });
  });

  it('says not-found for a missing profile', async () => {
    await expect(getProfile({ userId: 'nobody' })).rejects.toMatchObject({ code: 'not-found' });
    await expect(getProfile({})).rejects.toMatchObject({ code: 'not-found' });
  });
});

describe('updateProfile', () => {
  it('cleans and saves only the fields that were sent, keeping createdAt', async () => {
    await ensureProfile({});
    const createdAt = fake.get('users/u-me')?.createdAt;

    const { profile } = await updateProfile({
      bio: '  Exchange student  ',
      interests: [' Jazz ', 'jazz', '', 'coffee'],
    });

    expect(profile).toEqual({
      id: 'u-me',
      name: 'Banara',
      bio: 'Exchange student',
      interests: ['Jazz', 'coffee'],
    });
    expect(fake.get('users/u-me')).toEqual({ ...profile, createdAt });
  });

  it('rejects bad input without writing', async () => {
    await ensureProfile({});
    const before = fake.get('users/u-me');

    await expect(updateProfile({ name: '   ' })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(updateProfile({ bio: 'x'.repeat(501) })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    const interests = Array.from({ length: 21 }, (_, i) => `interest ${i}`);
    await expect(updateProfile({ interests })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    expect(fake.get('users/u-me')).toEqual(before);
  });

  it('says not-found if the profile was never created', async () => {
    await expect(updateProfile({ name: 'Bee' })).rejects.toMatchObject({ code: 'not-found' });
  });
});

/** Seeds another user's profile, with their username claim when they have one. */
function seedUser(id: string, username?: string) {
  fake.seed(`users/${id}`, {
    id,
    name: id,
    bio: '',
    interests: [],
    createdAt: '2026-10-01T12:00:00Z',
    ...(username ? { username } : {}),
  });
  if (username) fake.seed(`usernames/${username}`, { uid: id });
}

describe('setUsername', () => {
  it('cleans the username, claims it, and puts it on the profile', async () => {
    await ensureProfile({});

    const { profile } = await setUsername({ username: '  @Brooklyn_H ' });

    expect(profile).toMatchObject({ id: 'u-me', name: 'Banara', username: 'brooklyn_h' });
    expect(fake.get('users/u-me')).toMatchObject({ username: 'brooklyn_h' });
    expect(fake.get('usernames/brooklyn_h')).toEqual({ uid: 'u-me' });
    await expect(getProfile({})).resolves.toMatchObject({ profile: { username: 'brooklyn_h' } });
  });

  it('rejects badly formed usernames without writing', async () => {
    await ensureProfile({});
    const before = fake.get('users/u-me');

    for (const username of ['', '  ', 'ab', 'x'.repeat(21), 'brooklyn h', 'brooklyn.h', 'bré']) {
      await expect(setUsername({ username })).rejects.toMatchObject({ code: 'invalid-argument' });
    }
    expect(fake.get('users/u-me')).toEqual(before);
    expect(fake.all('usernames')).toEqual([]);
  });

  it("says already-exists for someone else's username", async () => {
    seedUser('u-maya', 'maya');
    await ensureProfile({});

    await expect(setUsername({ username: 'Maya' })).rejects.toMatchObject({
      code: 'already-exists',
    });
    expect(fake.get('usernames/maya')).toEqual({ uid: 'u-maya' });
    expect(fake.get('users/u-me')?.username).toBeUndefined();
  });

  it('frees the old username when it changes, so someone else can take it', async () => {
    await ensureProfile({});
    await setUsername({ username: 'first_name' });

    await setUsername({ username: 'second_name' });

    expect(fake.get('users/u-me')?.username).toBe('second_name');
    expect(fake.get('usernames/first_name')).toBeUndefined();
    expect(fake.get('usernames/second_name')).toEqual({ uid: 'u-me' });

    seedUser('u-maya');
    fake.uid = 'u-maya';
    await expect(setUsername({ username: 'first_name' })).resolves.toMatchObject({
      profile: { id: 'u-maya', username: 'first_name' },
    });
  });

  it('does nothing when setting the username the user already has', async () => {
    await ensureProfile({});
    await setUsername({ username: 'same_name' });
    const before = fake.get('users/u-me');

    await expect(setUsername({ username: 'SAME_NAME' })).resolves.toMatchObject({
      profile: { username: 'same_name' },
    });
    expect(fake.get('users/u-me')).toEqual(before);
  });

  it('needs a profile and a signed-in user', async () => {
    await expect(setUsername({ username: 'no_profile' })).rejects.toMatchObject({
      code: 'not-found',
    });
    fake.uid = null;
    await expect(setUsername({ username: 'signed_out' })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
  });

  it('is kept when other profile fields change', async () => {
    await ensureProfile({});
    await setUsername({ username: 'keeps_it' });

    const { profile } = await updateProfile({ bio: 'New bio' });

    expect(profile.username).toBe('keeps_it');
    expect(fake.get('users/u-me')).toMatchObject({ bio: 'New bio', username: 'keeps_it' });
  });
});

describe('searchUsers', () => {
  beforeEach(async () => {
    await ensureProfile({});
    await setUsername({ username: 'maya_me' });
    seedUser('u-maya', 'maya');
    seedUser('u-mayabelle', 'mayabelle');
    seedUser('u-mateo', 'mateo');
    seedUser('u-no-username');
  });

  it('finds usernames that start with the query, alphabetically, without me', async () => {
    const { users } = await searchUsers({ query: 'may' });
    expect(users.map((u) => u.username)).toEqual(['maya', 'mayabelle']);
    expect(users[0]).toEqual({
      id: 'u-maya',
      name: 'u-maya',
      bio: '',
      interests: [],
      username: 'maya',
    });
  });

  it('ignores case, spaces, and a leading @', async () => {
    const { users } = await searchUsers({ query: '  @MA ' });
    expect(users.map((u) => u.username)).toEqual(['mateo', 'maya', 'mayabelle']);
  });

  it('returns no users for empty input or characters a username cannot have', async () => {
    for (const query of ['', '   ', '@', 'ma ya', 'ma.', '%']) {
      await expect(searchUsers({ query })).resolves.toEqual({ users: [] });
    }
  });

  it('respects the limit, capped at 20', async () => {
    await expect(searchUsers({ query: 'ma', limit: 1 })).resolves.toMatchObject({
      users: [{ username: 'mateo' }],
    });
    for (let i = 0; i < 25; i += 1) seedUser(`u-extra${i}`, `extra_${String(i).padStart(2, '0')}`);
    const { users } = await searchUsers({ query: 'extra', limit: 100 });
    expect(users).toHaveLength(20);
  });

  it('requires sign-in', async () => {
    fake.uid = null;
    await expect(searchUsers({ query: 'ma' })).rejects.toMatchObject({ code: 'unauthenticated' });
  });
});
