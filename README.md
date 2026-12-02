# Roami

Roami is an iOS mobile app built with React Native and Expo for social travel discovery and planning, aimed at university students exploring an unfamiliar city. Users can search for places, explore recommendations on a map, save places, and plan trips. Seattle is the seeded demo city; trusted catalog editors can trigger imports of other cities from OpenStreetMap in Explore.

**Contents:** [Operational use cases](#operational-use-cases) · [Using the app](#using-the-app) · [Known limitations](#known-limitations) · [Prerequisites](#prerequisites) · [Build](#build) · [Test](#test) · [Run](#run) · [Quick start](#quick-start) · [Troubleshooting](#troubleshooting) · [Architecture](#architecture) · [Repository layout](#repository-layout) · [Version control/bug tracking/CI](#version-control-bug-tracking-and-ci) · [Team](#team)

## Operational use cases

These are the user flows wired from the app to Firebase. Follow the [Run](#run) steps to exercise them on an iOS Simulator or iPhone.

| Use case                                                       | Status                                                                                                                                                                                                                                                                                                   | How to see it work                                                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Sign up/sign in, persist the session, and sign out             | **Operational.** The auth screen uses Firebase Authentication. After sign-up, or on sign-in without a username, users must choose a unique username before entering the app. Profile and username writes go through `callApi` and the profile service to Firestore. | Start the local emulators and app below, create an account, and check Authentication and Firestore in the Emulator UI. |
| Explore places, search recommendations, and open place details | **Operational.** Explore searches the shared catalog and active recommendations. Recommendation ranking puts exact matches before broader matches, then favors more exact terms and more total matched terms; likes do not affect it. Catalog imports require the trusted `catalogEditor` claim. | In Explore, search for a place or recommendation (for example, `jazz`), change category/saved filters, and open a pin. |
| Save and unsave a place or recommendation                      | **Operational.** Explore and Saved use live Firestore-backed save services. Saved lets users add, edit, and clear private notes.                                                                                                                                                                        | Save a place or recommendation from Explore, then open Saved. Unsave from either screen.                               |
| Browse recommendation postcards                                | **Operational.** The Postcards tab reads the live feed for the selected city; cards can be flipped and “See place” opens the matching Explore details. Saving a recommendation is available from the details view.                                                                                       | Open Postcards, choose a city, flip a card, tap See place, then inspect or save the recommendation.                    |
| Browse an author's profile and postcards                       | **Operational.** Public profiles show active postcards with tag counts and a single-tag filter. Tapping your own name opens your Profile instead. | Tap an author's name or avatar in Postcards (including Following), or their name in search results or place details. |
| Follow contributors and browse their recommendations           | **Operational.** Signed-in users can follow/unfollow postcard authors; the Following feed includes only followed contributors' recommendations for the selected city. Users cannot follow themselves.                                                                                                    | Follow a contributor from an Everyone card or Find People, then select Following in Postcards. |
| Create trips and manage itineraries                            | **Operational.** Itineraries lists trips and starts trip creation. Create trips with dates and daily hours, plus optional starting locations and walking limits; open an itinerary by day, calendar, or map; add places or fixed activities; compare options; set times; move/reorder or remove stops; archive and restore trips. Legacy trips without preferences remain supported. | Create a trip from Itineraries, add catalog places, create a fixed activity, and archive/restore a trip.               |
| Set trip starting point and walking preference                 | **Operational as stored preferences.** Trip creation accepts a label-only starting location and a maximum walking distance or duration; the itinerary displays them, but the planner does not use them. | Create a trip with a starting location and/or walking preference, then view its itinerary.                             |
| Export an itinerary to a calendar                              | **Operational.** Add to calendar creates and shares an `.ics` file containing scheduled stops; at least one stop needs a start time. | Schedule a stop, open its itinerary, and tap Add to calendar. |
| View current/upcoming trip dashboard                           | **Operational.** Home shows the user's current or next trip, dates, today's stops, and upcoming activities, with empty, loading, error, and retry states.                                                                                                                                                | Open the Home tab and use Open itinerary.                                                                              |
| Record visits and personal place rankings                      | **Operational.** Users can mark a place visited and maintain their own category rankings from place details, itinerary stops, and the Saved journal. These are personal records, not a global leaderboard.                                                                                               | Open place details or Saved, then use the visit/journal controls.                                                      |
| Edit a profile and find people                                 | **Operational.** Profile editing supports name, bio, interests, and changing your unique username. Profile photos are stored on the current device. Find People searches usernames and shows an inline profile card. | Open Profile, edit your details, or search for a username. |
| View and delete your postcards                                 | **Operational.** My postcards lists the author's postcards and lets the author delete them. Deletion removes the postcard document; saved places and trip stops remain, even if they referenced it. | Open Profile, find My postcards, and confirm Delete. |
| Add, edit, or clear a private saved-place note                 | **Operational.** Saved uses the live `updateSavedNote` service; notes are private to the owner under Firestore rules.                                                                                                                                                                                    | Open Saved, add or edit a note, then clear it by saving an empty note.                                                 |
| Create a recommendation                                        | **Operational.** Write from place details or the + on Home, Postcards, or My postcards. The standalone flow searches the selected city's catalog; Send is disabled without a location and explains “Choose a location to continue.” Both forms submit through `createRecommendation`. | Tap +, choose a location, write a note, and send it. |
| Like, comment, and report postcards                            | **Operational.** Postcards support likes, comments, and reports; place details also have questions. | Open Postcards and use the social controls. |

### API registration and screen call sites

Every app API call used in live mode has a registered handler in `registerServices()`. Registration alone does not make a use case operational: a screen must call the handler. “Developer check only” refers to `backendCheck.ts`, which is not presented by the running app. Expo Router connects Home, Explore, Postcards, Itineraries, Saved, and Profile after sign-in; trip creation and itinerary details are protected routes.

| API call                                                        | Real service registered? | Screen/component call site                           |
| --------------------------------------------------------------- | -----------------------: | ---------------------------------------------------- |
| `ensureProfile`                                                 |                      Yes | Sign-up and app root                                 |
| `getProfile`, `updateProfile`, `setUsername`, `searchUsers`     |                      Yes | Username gate, Profile, Find People, and public profiles |
| `resolveCity`, `listPlaces`, `searchRecommendations`            |                      Yes | Explore and the postcard location picker             |
| `getPlace`                                                      |                      Yes | Explore place details                                |
| `getFeed`                                                       |                      Yes | Postcards (Everyone or Following)                    |
| `getFollowing`, `followUser`, `unfollowUser`                    |                      Yes | Postcards                                            |
| `createRecommendation`                                          |                      Yes | Place details and New postcard                       |
| `listMyRecommendations`, `deleteRecommendation`                 |                      Yes | Profile: My postcards                                |
| `listRecommendationsByAuthor`                                   |                      Yes | Public user profile                                  |
| Likes, comments, and `reportContent`                            |                      Yes | Postcards and place questions                        |
| `savePlace`, `listSavedPlaces`, `removeSavedPlace`              |                      Yes | Explore, place details, and Saved                    |
| `updateSavedNote`                                               |                      Yes | Saved                                                |
| `createTrip`                                                    |                      Yes | Itineraries                                          |
| `listTrips`, `getTrip`                                          |                      Yes | Itineraries, trip details, and Add to itinerary      |
| `addStop`                                                       |                      Yes | Add to itinerary from Explore/place details or Saved |
| `deleteTrip`, `setTripArchived`                                 |                      Yes | Itineraries and trip details                         |
| `moveStop`, `removeStop`, `updateStopTime`, `updateStopDetails` |                      Yes | Itinerary details                                    |
| `addFixedActivity`, `applyItinerary`                            |                      Yes | Itinerary details                                    |
| `addCandidate`                                                  |                      Yes | Add to itinerary                                     |
| `removeCandidate`                                               |                      Yes | Developer check only                                 |
| `listPreparation`, `savePreparation`, `removePreparation`       |                      Yes | Itinerary preparation checklist                      |
| `getPlaceJournal`, `markVisited`, `saveRanking`                 |                      Yes | Place details, itinerary, and Saved journal          |

Starting locations are label-only in the trip-creation UI; coordinates are optional in the shared model but not collected there. Walking preferences are persisted and displayed only. The itinerary can show straight-line walking-time estimates between located stops, but does not calculate walking routes or enforce limits.

The Firestore rules are deployed to project `roami-7c0bd` and were verified with two accounts: the second account was denied read, list, update, and delete on the first account's trip, trip stop, and saved-place note (20/20 checks). Saved places and notes are restricted to their owner. Trip owners and designated shared viewers may read trips and stops; only the owner may change them. Emulator tests also exercise these rules.

The local seed contains **2 users, 50 places, and 75 recommendations**. Coordinates are approximate sample pins; opening hours and walking times are unknown; recommendation text is illustrative, not user-submitted reviews. Sample postcards use illustrative photos. Seattle is the seeded catalog; other cities can be imported from OpenStreetMap. Fixture mode keeps app data in memory; use live mode with Firebase for persistence.

## Using the app

Once the app is running (see [Run](#run)), this walks through the main flow on an iPhone. The bottom tabs are Home, Explore, Postcards, Itineraries, Saved, and Profile.

1. **Sign in.** Tap **Create account** and enter a name (up to 60 characters), an email, and a password of at least 6 characters. Tap **Show** to check the password. After sign-up, choose a unique username before entering the app; existing accounts without one see the same screen until they choose one. Later, use **Sign in**. If you forget your password, tap **Forgot password?** and then **Send reset link**. You stay signed in until you tap **Sign out** on the Profile tab.
2. **Find and save a place.** In Explore, search for a Seattle place (for example, `coffee`), tap a pin to open its details, and save it. Tap Unsave to remove it again; Saved shows an **Undo** right after you remove a place.
3. **Add a private note.** In Saved, open the place and use **Add a note**. You can edit it or clear it by saving an empty note. Only you can see it.
4. **Browse and write Postcards.** Open Postcards, flip a card, and tap **See place** to open that place in Explore. Use Following to see people you follow, or tap an author to view their postcards and filter by tag. To write one, tap **+** on Home, Postcards, or My postcards, choose a catalog location, and add your note, tags, and optional visit date and source links. You can also write from place details.
5. **Plan and export a trip.** In Itineraries, create a trip, add a saved place to a day, and set a time. View it by day, calendar, or map. Use **Add to calendar** to share an `.ics` file of timed stops. Trips can be archived, restored, and deleted.
6. **Use Profile and Home.** Edit your profile or change your username, search for people, and view or delete your own postcards in Profile. Home shows your current or next trip and today's stops.

## Known limitations

- The itinerary planner does not use starting points or walking limits. Walking times, when available, are straight-line estimates rather than routed estimates.
- There is no user-blocking flow, and collections are not exposed in the app.
- A postcard must be written for an existing catalog place.
- Profile photos are local to the device; other users see initials.

## Prerequisites

| Tool                | Needed for                            | Version/setup                                                                                                                                                |
| ------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node.js and npm     | Install, build, test, and run         | Node 20+ is required; use **Node 24.x**. Current Expo/React Native dependencies do not support Node 20, and the backend and CI use Node 24. |
| Java JDK            | Firebase emulator tests or local emulator demo | **Java 21 or newer** for the Firestore emulator; not needed to run the app against Firebase or fixtures. |
| Git                 | Clone and contribute                  | Current Git                                                                                                                                                  |
| macOS with Xcode    | iOS Simulator                         | Install Xcode and its command-line tools. Not required when using a physical iPhone with Expo Go.                                                            |
| iPhone with Expo Go | Run on a physical iOS device          | Install the current Expo Go app from the App Store.                                                                                                          |

**Supported platforms.** Roami is developed on macOS. Commands in this README are for macOS (zsh or bash), and a Windows (PowerShell) version is given wherever the command differs. The team has not tested the Windows steps. Running on an iPhone with Expo Go works from either system; the iOS Simulator needs a Mac with Xcode.

For emulator tests or the optional local demo, install a Java 21 JDK (for example, [Eclipse Temurin 21](https://adoptium.net/temurin/releases/?version=21)). Then, in a new terminal, set and verify `JAVA_HOME`.

**macOS:**

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
java -version
echo "$JAVA_HOME"
```

If that works, add the `JAVA_HOME` export to your shell profile (for example, `~/.zshrc`) so new terminals also use Java 21.

**Windows (PowerShell):** In the Temurin installer, turn on the "Set JAVA_HOME variable" option. If you skipped it, set it yourself, using the folder the JDK was installed to (check `C:\Program Files\Eclipse Adoptium`):

```powershell
setx JAVA_HOME "C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot"
```

Then open a **new** PowerShell window and check:

```powershell
java -version
echo $env:JAVA_HOME
```

A Firebase account or global Firebase CLI install is not required for local build, tests, or emulator use; `npx` downloads the CLI when needed.

Clone the repository:

```bash
git clone https://github.com/penacoat/Roami.git
cd Roami
```

## Build

Run from the repository root. Each app/package has its own lockfile; there is no root `package.json`.

```bash
npm --prefix mobile ci
npm --prefix backend ci
npm --prefix mobile run typecheck
npm --prefix backend run build
```

Expo bundles the app when it runs. To build and launch the native iOS app in the Simulator, use `npm --prefix mobile run ios` on a Mac with Xcode; for Expo Go, use the [Run](#run) steps instead. The backend build compiles the TypeScript seed/tooling sources.

## Test

### Mobile checks

Run Jest locally with `test`. Mobile CI uses `test:ci` alongside lint, formatting, and typecheck:

```bash
npm --prefix mobile test
npm --prefix mobile run lint
npm --prefix mobile run format:check
npm --prefix mobile run typecheck
npm --prefix mobile run test:ci
```

### Backend unit tests without emulators

The seed-data, seed-search, and seed-safety tests do not need a running Firebase emulator:

```bash
npm --prefix backend run test:rules -- --runInBand test/seedData.test.ts test/seedSearch.test.ts test/seedSafety.test.ts
```

### Backend emulator tests

The complete suite includes Firestore rules, recommendation/seed integration, and seed unit tests. It runs against local Auth and Firestore emulators; Java 21 or newer is required:

```bash
npx --yes firebase-tools@15.37.0 emulators:exec --only auth,firestore "npm --prefix backend run test:rules -- --runInBand --testTimeout=60000"
```

The `PERMISSION_DENIED` console warnings are expected. They come from tests that check the rules reject unauthorized writes.

### Adding a test

**Mobile tests** go in `mobile/__tests__/`, in a file named `<Name>.test.ts` (or `.test.tsx` for screens and components). They run on Jest with the `jest-expo` preset and need no emulator. A small example, `mobile/__tests__/myFeature.test.ts`:

```ts
import { expect, it } from '@jest/globals';

import { formatMinutes } from '../src/trips/stopTime';

it('shows midnight as 12:00am', () => {
  expect(formatMinutes(0)).toBe('12:00am');
});
```

Run only that file (the text after `--` matches file names):

```bash
npm --prefix mobile test -- myFeature
```

**Backend tests** go in `backend/test/`, in a file named `<name>.test.ts`. Jest only looks in that folder. A small example, `backend/test/myFeature.test.ts`:

```ts
import { requireFirestoreEmulatorHost } from "../src/scripts/seed";

it("accepts the local Firestore emulator address", () => {
  expect(
    requireFirestoreEmulatorHost({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }),
  ).toBe("127.0.0.1:8080");
});

it("refuses to run when the address is missing", () => {
  expect(() => requireFirestoreEmulatorHost({})).toThrow(
    "FIRESTORE_EMULATOR_HOST is not set",
  );
});
```

Run only that file:

```bash
npm --prefix backend run test:rules -- --runInBand test/myFeature.test.ts
```

**When you need an emulator:** only for tests that talk to Firestore or Auth, which are the rules and integration tests (`firestore.rules.test.ts`, `osmPlaces.rules.test.ts`, `recommendation-service.integration.test.ts`, `seed.integration.test.ts`). Run those inside `emulators:exec`, as shown above. Tests that only call your own code, such as all mobile tests and the backend seed unit tests, run by themselves. In mobile tests, mock Firebase instead of connecting to it.

## Run

### Run the app

Use Node 24 (Node 20+; current Expo/React Native dependencies require a newer version than Node 20). From the repository root:

```bash
npm --prefix mobile install
```

Create `mobile/.env` with your Firebase client API key from the Firebase Console; never commit the file or key value:

```dotenv
EXPO_PUBLIC_FIREBASE_API_KEY=<your-firebase-api-key>
EXPO_PUBLIC_FIREBASE_PROJECT_ID=roami-7c0bd
EXPO_PUBLIC_API_MODE=live
```

Leave `EXPO_PUBLIC_EMULATOR_HOST` empty to use the real project. Add any other Firebase client values required by your project from `mobile/.env.example`. Then start Expo:

```bash
cd mobile
npx expo start --clear
```

Scan the QR code with an iPhone to open Expo Go. Leaving `EXPO_PUBLIC_API_MODE` empty uses in-memory fixture data; sign-in still uses Firebase unless `EXPO_PUBLIC_FRONTEND_PREVIEW=true`. Mobile tests run with `npm --prefix mobile test`. Java 21 and Firebase emulators are unnecessary for these app and mobile-test flows; they are used for rules/integration tests via `emulators:exec` and the optional local demo below.

### Optional local emulator demo

For isolated local Firebase Authentication and Firestore, use the emulators below. Emulator data is cleared when an emulator is restarted.

1. **Start only the emulators the app uses.** From the repository root, leave this terminal running:

   ```bash
   npx --yes firebase-tools emulators:start --only auth,firestore
   ```

   Firebase config assigns Auth port **9099** and Firestore port **8080**. The Emulator UI defaults to `http://127.0.0.1:4000`.

2. **Seed demo data.** In another repository-root terminal, run after each emulator restart:

   ```bash
   npm --prefix backend run seed
   ```

   The package script builds the seed code and sets `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` for the seed process, so no manual export is needed. On Windows PowerShell, the inline variable in that script does not work, so run these instead:

   ```powershell
   npm --prefix backend run build
   cd backend
   $env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8080"
   node lib/scripts/seed.js
   cd ..
   ```

   The seed script refuses non-local emulator addresses. It uses deterministic IDs, so rerunning it replaces the same documents rather than duplicating them.

3. **Configure the mobile app.** Create `mobile/.env` (do not commit it). For the local emulator demo, use:

   ```dotenv
   EXPO_PUBLIC_FIREBASE_API_KEY=<any-nonempty-emulator-key>
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=roami-7c0bd
   EXPO_PUBLIC_API_MODE=live
   EXPO_PUBLIC_EMULATOR_HOST=127.0.0.1
   ```

   The local emulator demo needs those four values. Use any nonempty placeholder for the emulator API key; it is not validated by the emulators. The project ID must match the emulator/seed configuration. `EXPO_PUBLIC_EMULATOR_HOST` is used for both Auth (`9099`) and Firestore (`8080`).

   For an iOS Simulator on the same Mac, keep `127.0.0.1`. For a physical iPhone, set the host to the Mac's current network IP (on many Macs, `ipconfig getifaddr en0`; on Windows, run `ipconfig` and use the IPv4 Address of your Wi-Fi adapter) and keep the phone and computer on the same Wi-Fi. The address can change when Wi-Fi changes; update `.env` and restart Expo when it does.

   `mobile/.env.example` also lists the Firebase configuration keys used when connecting to a real Firebase project: `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `EXPO_PUBLIC_FIREBASE_APP_ID`. The app also reads `EXPO_PUBLIC_FRONTEND_PREVIEW`; set it to `true` to bypass sign-in and Firebase and use fixture data only. Do not enable preview mode for emulator-backed persistence.

4. **Start Expo.** From the repository root:

   ```bash
   npm --prefix mobile start -- --clear
   ```

   Press `i` for the iOS Simulator, or scan the QR code with the iPhone Camera app to open Expo Go. Use a Mac with Xcode for the Simulator.

5. **Exercise the operational flows.** Create an account, then use Explore, Postcards, Itineraries, and Saved. In Postcards, flip a card and tap See place to open its Explore details; save it or add it to an itinerary. Explore and Saved also expose Add to itinerary for catalog places. Create an itinerary, choose a day and optionally a visit time for the place, then open the itinerary to view stops by day, set/change/clear times, move stops between days, or remove them. Saving and unsaving work in Explore and Saved. In the Emulator UI, inspect Authentication and Firestore to confirm the writes.

   To test importing a city that is not already in the catalog, first create a user, copy its UID from the Auth Emulator UI, then grant the editor claim in another repository-root terminal:

   ```bash
   FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
     ROAMI_ADMIN_PROJECT_ID=roami-7c0bd \
     npm --prefix backend run set-catalog-editor -- <user-uid> grant
   ```

   On Windows PowerShell:

   ```powershell
   $env:FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099"
   $env:ROAMI_ADMIN_PROJECT_ID = "roami-7c0bd"
   npm --prefix backend run set-catalog-editor -- <user-uid> grant
   ```

   Sign out and back in so the app receives the updated token. Do not grant catalog editor access broadly in a real project; see [the city import guide](docs/city-import.md).

To run against the team's real Firebase project instead, copy `mobile/.env.example` to `mobile/.env`, fill in its Firebase values from the team's [living document](https://docs.google.com/document/d/1Kz8SdI8w7-ivWgA3terH4hSaZwHyNAZs51WpcsMWDO0/edit?usp=sharing), leave `EXPO_PUBLIC_EMULATOR_HOST` empty, and use the intended API mode. Never commit `.env`.

## Quick start

For the optional local emulator demo, after cloning, installing dependencies, and configuring Java 21+, use three terminals from the repository root:

```bash
# Terminal 1
npx --yes firebase-tools emulators:start --only auth,firestore
```

```bash
# Terminal 2 (after the emulators are ready; repeat after emulator restarts)
npm --prefix backend run seed
```

Create `mobile/.env` with the four demo values shown in [Run](#run), then:

```bash
# Terminal 3
npm --prefix mobile start -- --clear
```

The iOS Simulator uses `127.0.0.1`; a physical phone needs the Mac's reachable network IP in `.env`. Keep the phone and computer on the same Wi-Fi and allow Expo Go to access the local network.

## Troubleshooting

| Symptom                                                  | Fix                                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase CLI says Java is too old or cannot find Java 21 | Install JDK 21+, set `JAVA_HOME` (macOS: `$(/usr/libexec/java_home -v 21)`; Windows: see Prerequisites), open a new terminal, and check `java -version`. |
| Sign-in reports `auth/invalid-refresh-token`             | Sign out and sign in again to refresh the persisted session. If the stale session remains, clear Expo Go's app storage and sign in again.                                                                                             |
| Sign-in spins, or the app reports a network error        | Confirm Auth and Firestore emulators are running on 9099 and 8080. Confirm `EXPO_PUBLIC_EMULATOR_HOST` is reachable from the device. Restart Expo with `--clear`.                                                                     |
| Expo Go says the project needs a newer version           | Update Expo Go from the App Store, then restart the project with `npm --prefix mobile start -- --clear`.                                                                                                                              |
| Works in Simulator but not on an iPhone                  | `127.0.0.1` points to the phone itself. Set `EXPO_PUBLIC_EMULATOR_HOST` to the Mac's current Wi-Fi/LAN IP, ensure both devices share a network that permits peer connections, and restart Expo. Re-check the IP after changing Wi-Fi. |
| Windows: phone cannot reach the app or emulator          | Allow Node.js through Windows Defender Firewall on private networks, or start Expo with `npx expo start --tunnel`. |
| Explore shows fixture/demo data or saves are temporary   | Check `EXPO_PUBLIC_API_MODE=live`, ensure `EXPO_PUBLIC_FRONTEND_PREVIEW` is not `true`, and confirm the file is exactly `mobile/.env`; restart Expo with `--clear`.                                                                   |
| Seattle places are missing                               | Restarting the emulator clears its data. Run `npm --prefix backend run seed` again.                                                                                                                                                   |
| Port 8080 or 9099 is already in use                      | Stop the other emulator process, then restart the emulator command.                                                                                                                                                                   |
| `npm` reports a missing lockfile/package after pulling   | From the repository root, run `npm --prefix mobile ci` and `npm --prefix backend ci` again. Do not run `npm ci` at the repository root; it has no root package manifest.                                                              |

## Architecture

The app uses Firebase Authentication and Cloud Firestore directly through the Firebase client SDK. There is no separate HTTP application server in the app request path. `backend/` contains the seed script, tests, and TypeScript tooling. The project does not use Cloud Functions; the local flows and instructions here use only the Auth and Firestore emulators.

**Why there are no Cloud Functions.** Deploying Cloud Functions needs a paid Firebase billing plan, which the project's $0 budget rules out. The server-side checks that a function would normally do live in `firestore.rules` instead: only the owner can read or change saves and notes; trips and stops can also be read by designated shared viewers; writes must match the expected fields and size limits (for example, a profile name is 1–60 characters); and only users with the `catalogEditor` claim can write to the shared place catalog. The rules are covered by the emulator test suite in `backend/test/`. `backend/` is a tooling package (seed script, rules tests, admin scripts), not a deployable server.

The intended data path is:

```text
Screen → callApi(name, request) → registered service → repository → Firestore
```

- **Screens** use `callApi` for app data calls; authentication uses Firebase Authentication.
- **`callApi`** checks calls against the contract in `shared/src/api.ts`. In `live` mode it invokes a registered handler; an unregistered handler falls back to fixtures.
- **Services** in `mobile/src/services/` validate requests and coordinate repositories and pure logic.
- **Repositories** in `mobile/src/repositories/` access Firestore.
- **Pure logic** in `mobile/src/logic/` contains search matching and trip validation.
- **Shared types** in `shared/src/` define API requests/responses and data models.
- **`firestore.rules`** enforces server-side access and write constraints.

ESLint checks the intended layering; see [docs/coding-guidelines.md](docs/coding-guidelines.md). More developer references: [where code goes](docs/where-code-goes.md), [shared models](docs/shared-models.md), and [city import and catalog editor setup](docs/city-import.md). The setup guides in `docs/mobile-app-setup.md` and `docs/firebase-setup.md` contain stale SDK, Node, or Functions instructions; use this README for current installation, emulator, and run steps.

Native map tiles, gestures, keyboard behavior, and tab/panel layout still need an iPhone or simulator check; browser review uses a labeled map substitute. Seattle is the seeded demo city; other cities rely on OpenStreetMap imports. Some itinerary validation lives in client code. Values bundled into a mobile app (including Firebase client configuration) are public; access control belongs in Firestore rules. Search caches each city's data for 60 seconds.

## Repository layout

```text
Roami/
├── mobile/
│   ├── App.tsx
│   ├── src/
│   │   ├── app/                 # Protected sign-in, tabs, trip creation, and itinerary details
│   │   ├── api/                 # API client and fixture handlers
│   │   ├── auth/                # Authentication UI and Firebase Auth
│   │   ├── components/          # Recommendation and itinerary UI components
│   │   ├── dev/                 # Developer checks (not mounted in the app)
│   │   ├── logic/               # Pure search and trip logic
│   │   ├── repositories/        # Firestore data access
│   │   ├── screens/             # Home, Explore, Saved, Postcards, and itinerary screens
│   │   └── services/            # Registered live API handlers
│   ├── __tests__/               # Jest tests
│   ├── test-utils/              # In-memory Firestore test helper
│   ├── package.json
│   └── .env.example
├── backend/
│   ├── src/scripts/             # Seed data and emulator seed command
│   ├── test/                    # Rules and integration/unit tests
│   ├── package.json
│   └── tsconfig.json
├── shared/src/                  # API contract, models, and views
├── docs/                        # Setup and contributor guides
├── .github/workflows/           # GitHub Actions CI
├── firestore.rules
├── firestore.indexes.json
└── firebase.json
```

The generated backend build output is not source and is omitted from this tree.

## Version control, bug tracking, and CI

- **Version control:** Work on a branch; do not commit directly to `main`. Use a branch such as `<github-username>/<short-description>` (for example, `bhelle/trips`) and open a pull request for review. The README documents this team practice; no claim is made here about GitHub branch-protection settings.
- **Bug tracking:** Report defects in [GitHub Issues](https://github.com/penacoat/Roami/issues), including reproduction steps and expected/actual behavior. Link the fixing pull request to its issue (for example, `Fixes #12`).
- **Build and testing:** Follow the [Build](#build) and [Test](#test) commands. Run formatting and lint checks before opening a pull request.
- **CI:** [`.github/workflows/mobile-ci.yml`](.github/workflows/mobile-ci.yml) runs on pushes to `main` and pull requests targeting `main`. It uses Node 24 and runs `npm ci`, mobile lint, Prettier format check, TypeScript typecheck, and `npm run test:ci`. A separate backend job installs both dependency trees, builds the backend, and runs its Jest and Firestore rules tests with Java 21 and the Auth/Firestore emulators.

Contributor notes: import shared types with `import type`; prefer additive changes to shared contracts; represent unknown values as `null` rather than `0` or “closed”; and never commit `.env`, service-account keys, `node_modules/`, or debug logs. Do not run `npm audit fix --force`.

## Team

| Name            | Role                             |
| --------------- | -------------------------------- |
| Antonia Kwan    | Project Manager, UI and frontend |
| Ameli Graff     | UI and frontend                  |
| Athena Bao      | UX research, frontend            |
| Rui Chu         | Scrum Master, backend            |
| Penelope Coates | Backup Scrum Master, backend     |
| Brooklyn Helle  | Backend                          |

Living document (requirements, design, and process): [Google Docs](https://docs.google.com/document/d/1Kz8SdI8w7-ivWgA3terH4hSaZwHyNAZs51WpcsMWDO0/edit?usp=sharing).
