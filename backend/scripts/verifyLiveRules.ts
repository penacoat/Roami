import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  inMemoryPersistence,
  initializeAuth,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';

type Result = {
  check: string;
  expected: string;
  actual: string;
  passed: boolean;
};

type TestAccount = {
  email: string;
  password: string;
  user: User;
};

const results: Result[] = [];
const leftovers = new Set<string>();
const timestamp = Date.now();
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(scriptDirectory, '../../mobile/.env');
const emulatorVariables = [
  'FIRESTORE_EMULATOR_HOST',
  'FIREBASE_AUTH_EMULATOR_HOST',
  'EXPO_PUBLIC_EMULATOR_HOST',
];

function record(check: string, expected: string, actual: string, passed: boolean) {
  results.push({ check, expected, actual, passed });
}

function errorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return 'error';
}

function safeError(error: unknown, apiKey: string): string {
  const message = error instanceof Error ? error.message : String(error);
  const safeMessage = apiKey ? message.replaceAll(apiKey, '[redacted]') : message;
  return `${errorCode(error)}: ${safeMessage}`;
}

function printReport() {
  console.log('\n| Check | Expected | Actual |');
  console.log('| --- | --- | --- |');
  for (const result of results) {
    const status = result.passed ? 'PASS' : 'FAIL';
    const actual = `${status}: ${result.actual}`.replaceAll('|', '\\|').replaceAll('\n', ' ');
    console.log(`| ${result.check} | ${result.expected} | ${actual} |`);
  }
  console.log(`\nLeftovers: ${leftovers.size ? [...leftovers].join(', ') : 'none'}`);
}

function denied(error: unknown): boolean {
  return errorCode(error) === 'permission-denied';
}

async function expectDeniedRead(
  check: string,
  reference: DocumentReference,
  apiKey: string,
) {
  try {
    const snapshot = await getDoc(reference);
    const actual = snapshot.exists() ? 'document was returned' : 'no document returned';
    record(check, 'denied or no document', actual, !snapshot.exists());
  } catch (error) {
    const isDenied = denied(error);
    record(check, 'denied or no document', safeError(error, apiKey), isDenied);
  }
}

async function expectDeniedMutation(
  check: string,
  action: () => Promise<unknown>,
  apiKey: string,
) {
  try {
    await action();
    record(check, 'denied', 'mutation succeeded', false);
  } catch (error) {
    record(check, 'denied', safeError(error, apiKey), denied(error));
  }
}

async function expectDeniedOrEmptyQuery(
  check: string,
  request: ReturnType<typeof query>,
  apiKey: string,
) {
  try {
    const snapshot = await getDocs(request);
    record(
      check,
      'denied or zero documents',
      `query returned ${snapshot.size} document(s)`,
      snapshot.empty,
    );
  } catch (error) {
    record(check, 'denied or zero documents', safeError(error, apiKey), denied(error));
  }
}

async function signInAs(
  auth: ReturnType<typeof initializeAuth>,
  account: TestAccount,
  currentUser: User | null,
) {
  if (currentUser?.uid === account.user.uid) return account.user;
  if (currentUser) await signOut(auth);
  return (await signInWithEmailAndPassword(auth, account.email, account.password)).user;
}

async function run() {
  for (const name of emulatorVariables) {
    if (process.env[name]) {
      record('Live-only configuration', 'no emulator host configured', `${name} is set`, false);
      return;
    }
  }

  let env: Record<string, string>;
  try {
    env = parseEnv(readFileSync(envPath, 'utf8'));
  } catch (error) {
    record('Read mobile Firebase config', 'mobile/.env is readable', safeError(error, ''), false);
    return;
  }

  const apiKey = env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '';
  const projectId = env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '';
  if (!apiKey || !projectId) {
    record('Read mobile Firebase config', 'API key and project ID present', 'required value missing', false);
    return;
  }
  if (projectId !== 'roami-7c0bd') {
    record('Live project guard', 'roami-7c0bd', projectId, false);
    return;
  }
  record('Live project guard', 'roami-7c0bd', projectId, true);

  const app = initializeApp({ apiKey, projectId }, `live-rules-check-${timestamp}`);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  const db = getFirestore(app);
  let accountA: TestAccount | null = null;
  let accountB: TestAccount | null = null;
  let tripReference: DocumentReference | null = null;
  let stopReference: DocumentReference | null = null;
  let savedReference: DocumentReference | null = null;
  let tripId = '';
  let stopId = '';
  let placeId = '';

  try {
    const password = randomBytes(32).toString('base64url');
    const emailA = `rules-check-${timestamp}-a@example.com`;
    try {
      const credential = await createUserWithEmailAndPassword(auth, emailA, password);
      accountA = { email: emailA, password, user: credential.user };
      record('Create test account A', 'account created', 'account created', true);
    } catch (error) {
      record('Create test account A', 'account created', safeError(error, apiKey), false);
      console.error(`Sign-up with example.com failed; stopping: ${safeError(error, apiKey)}`);
      return;
    }

    try {
      const places = await getDocs(query(collection(db, 'places'), limit(1)));
      if (places.empty) {
        record('Find existing place', 'one existing place ID', 'no places returned', false);
        return;
      }
      placeId = places.docs[0].id;
      record('Find existing place', 'one existing place ID', placeId, true);
    } catch (error) {
      record('Find existing place', 'one existing place ID', safeError(error, apiKey), false);
      return;
    }

    tripId = `rules-check-trip-${timestamp}`;
    stopId = `rules-check-stop-${timestamp}`;
    const saveId = `${accountA.user.uid}_${placeId}`;
    tripReference = doc(db, 'trips', tripId);
    stopReference = doc(db, 'tripStops', stopId);
    savedReference = doc(db, 'savedPlaces', saveId);

    const now = new Date().toISOString();
    const trip = {
      id: tripId,
      ownerId: accountA.user.uid,
      city: 'Seattle',
      startDate: now.slice(0, 10),
      endDate: now.slice(0, 10),
      dailyWindow: { start: '09:00', end: '21:00' },
      startingPoints: [],
      walkingLimit: null,
      candidatePlaceIds: [],
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(tripReference, trip);
      record('A creates trip at revision 1', 'created', 'created', true);
    } catch (error) {
      record('A creates trip at revision 1', 'created', safeError(error, apiKey), false);
    }

    let expectedRevision = 1;
    if (tripReference) {
      try {
        const batch = writeBatch(db);
        batch.update(tripReference, { revision: 2, updatedAt: new Date().toISOString() });
        batch.set(stopReference, {
          id: stopId,
          tripId,
          placeId,
          title: null,
          recommendationIds: [],
          day: 1,
          order: 1,
          startTime: null,
          visitMinutes: 60,
          walkingMinutesFromPrevious: null,
          isFixed: false,
          isRequired: false,
          warnings: [],
        });
        await batch.commit();
        expectedRevision = 2;
        record('A creates trip stop with revision bump', 'created', 'created', true);
      } catch (error) {
        record('A creates trip stop with revision bump', 'created', safeError(error, apiKey), false);
      }
    }

    const personalNote = `Live rules verification ${timestamp}`;
    try {
      await setDoc(savedReference, {
        id: saveId,
        userId: accountA.user.uid,
        placeId,
        recommendationIds: [],
        personalNote,
        createdAt: now,
      });
      record('A creates saved place with private note', 'created', 'created', true);
    } catch (error) {
      record(
        'A creates saved place with private note',
        'created',
        safeError(error, apiKey),
        false,
      );
    }

    const tripSnapshot = await getDoc(tripReference);
    const tripReadBack =
      tripSnapshot.exists() &&
      tripSnapshot.data().ownerId === accountA.user.uid &&
      tripSnapshot.data().revision === expectedRevision;
    record(
      'A reads back trip',
      `present at revision ${expectedRevision}`,
      tripSnapshot.exists() ? `present at revision ${tripSnapshot.data().revision}` : 'not found',
      tripReadBack,
    );

    const stopSnapshot = await getDoc(stopReference);
    const stopReadBack =
      stopSnapshot.exists() &&
      stopSnapshot.data().id === stopId &&
      stopSnapshot.data().tripId === tripId;
    record(
      'A reads back trip stop',
      'present and linked to test trip',
      stopSnapshot.exists() ? `present; trip ${stopSnapshot.data().tripId}` : 'not found',
      stopReadBack,
    );

    const savedSnapshot = await getDoc(savedReference);
    const savedReadBack =
      savedSnapshot.exists() &&
      savedSnapshot.data().userId === accountA.user.uid &&
      savedSnapshot.data().personalNote === personalNote;
    record(
      'A reads back saved place and note',
      'present with private note',
      savedSnapshot.exists()
        ? `present; note ${savedSnapshot.data().personalNote === personalNote ? 'matches' : 'differs'}`
        : 'not found',
      savedReadBack,
    );

    await signOut(auth);
    const emailB = `rules-check-${timestamp}-b@example.com`;
    const passwordB = randomBytes(32).toString('base64url');
    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        emailB,
        passwordB,
      );
      accountB = {
        email: emailB,
        password: passwordB,
        user: credential.user,
      };
      record('Create test account B', 'account created', 'account created', true);
    } catch (error) {
      record('Create test account B', 'account created', safeError(error, apiKey), false);
      console.error(`Sign-up with example.com failed; stopping: ${safeError(error, apiKey)}`);
      return;
    }

    await expectDeniedRead('B reads A trip', tripReference, apiKey);
    await expectDeniedRead('B reads A trip stop', stopReference, apiKey);
    await expectDeniedRead('B reads A saved place and note', savedReference, apiKey);

    await expectDeniedOrEmptyQuery(
      'B lists A trips',
      query(collection(db, 'trips'), where('ownerId', '==', accountA.user.uid)),
      apiKey,
    );
    await expectDeniedOrEmptyQuery(
      'B lists A saved places',
      query(collection(db, 'savedPlaces'), where('userId', '==', accountA.user.uid)),
      apiKey,
    );

    let currentRevision = expectedRevision;
    let tripUpdateSucceeded = false;
    await expectDeniedMutation(
      'B updates A trip',
      async () => {
        await updateDoc(tripReference, {
          city: 'Unauthorized rules-check edit',
          revision: currentRevision + 1,
          updatedAt: new Date().toISOString(),
        });
        currentRevision += 1;
        tripUpdateSucceeded = true;
      },
      apiKey,
    );

    await expectDeniedMutation(
      'B updates A trip stop',
      async () => {
        const batch = writeBatch(db);
        batch.update(tripReference, {
          revision: currentRevision + 1,
          updatedAt: new Date().toISOString(),
        });
        batch.update(stopReference, { isRequired: true });
        await batch.commit();
        currentRevision += 1;
      },
      apiKey,
    );

    await expectDeniedMutation(
      'B updates A saved note',
      () => updateDoc(savedReference, { personalNote: 'Unauthorized note edit' }),
      apiKey,
    );

    await expectDeniedMutation('B deletes A trip stop', () => deleteDoc(stopReference), apiKey);
    await expectDeniedMutation('B deletes A trip', () => deleteDoc(tripReference), apiKey);
    await expectDeniedMutation('B deletes A saved place', () => deleteDoc(savedReference), apiKey);

    if (tripUpdateSucceeded) {
      record(
        'B trip update did not alter cleanup ownership',
        'unauthorized write denied',
        'unauthorized update succeeded',
        false,
      );
    }
  } catch (error) {
    record('Live rules verification execution', 'all checks completed', safeError(error, apiKey), false);
  } finally {
    if (accountA && tripReference && stopReference && savedReference) {
      try {
        await signInAs(auth, accountA, auth.currentUser);
        const [tripSnapshot, stopSnapshot, savedSnapshot] = await Promise.all([
          getDoc(tripReference),
          getDoc(stopReference),
          getDoc(savedReference),
        ]);
        const batch = writeBatch(db);
        let deletes = 0;
        if (stopSnapshot.exists() && stopSnapshot.data().tripId === tripId) {
          batch.delete(stopReference);
          deletes += 1;
        }
        if (tripSnapshot.exists() && tripSnapshot.data().ownerId === accountA.user.uid) {
          batch.delete(tripReference);
          deletes += 1;
        }
        if (
          savedSnapshot.exists() &&
          savedSnapshot.data().userId === accountA.user.uid &&
          savedSnapshot.data().placeId === placeId
        ) {
          batch.delete(savedReference);
          deletes += 1;
        }
        if (deletes) await batch.commit();

        const remaining = await Promise.all([
          getDoc(tripReference),
          getDoc(stopReference),
          getDoc(savedReference),
        ]);
        const paths = [
          `trips/${tripId}`,
          `tripStops/${stopId}`,
          `savedPlaces/${accountA.user.uid}_${placeId}`,
        ];
        remaining.forEach((snapshot, index) => {
          if (snapshot.exists()) leftovers.add(paths[index]);
        });
        record(
          'Delete A test documents',
          'all test documents deleted',
          leftovers.size ? `leftovers: ${[...leftovers].join(', ')}` : 'all test documents deleted',
          leftovers.size === 0,
        );
      } catch (error) {
        if (tripId) leftovers.add(`trips/${tripId} (cleanup could not verify)`);
        if (stopId) leftovers.add(`tripStops/${stopId} (cleanup could not verify)`);
        if (placeId) leftovers.add(`savedPlaces/${accountA.user.uid}_${placeId} (cleanup could not verify)`);
        record('Delete A test documents', 'all test documents deleted', safeError(error, ''), false);
      }
    }

    for (const [label, account] of [
      ['A', accountA],
      ['B', accountB],
    ] as const) {
      if (!account) continue;
      try {
        await signInAs(auth, account, auth.currentUser);
        await deleteUser(auth.currentUser!);
        record(`Delete test account ${label}`, 'account deleted', 'account deleted', true);
      } catch (error) {
        leftovers.add(`auth-user:${account.user.uid}`);
        record(
          `Delete test account ${label}`,
          'account deleted',
          safeError(error, ''),
          false,
        );
      }
    }

    try {
      await deleteApp(app);
    } catch (error) {
      record('Close Firebase app', 'app closed', safeError(error, ''), false);
    }
  }
}

run()
  .catch((error: unknown) => {
    record('Live rules verification execution', 'all checks completed', safeError(error, ''), false);
  })
  .finally(() => {
    printReport();
    if (results.some((result) => !result.passed)) process.exitCode = 1;
  });
