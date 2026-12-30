# Firebase web sign-in against the Auth emulator

**Date:** 2026-12-30
**Status:** Approved in discussion on 2026-12-30

## Purpose

Sign in on the web app with Google or Apple through the Firebase Auth
emulator, then call `POST /v1/auth/login` with the Firebase ID token. No
Firebase project, billing or credentials are needed for local development.

## Decisions

- **Emulator in Compose.** A `firebase-auth` service with a pinned
  `firebase-tools`, project ID `demo-bandwich`, ports 9099 (Auth) and 4000
  (UI) published on loopback only. The `demo-` prefix means it can never
  reach a real project.
- **Always started with the API.** `./bw dev api`, `./bw db seed` and
  `./bw db reset` start it. There is no separate command. In emulator mode
  the Admin SDK looks the user up on every `verifyIdToken`, so the API
  cannot verify tokens without it.
- **Filled from Postgres.** The emulator keeps nothing between restarts. A
  sync step imports every user that has an `auth_id`, using `auth_id` as the
  Firebase uid. Users who signed up during testing are therefore restored
  too, not only seeded ones.
- **Providers come from the seed file.** `users.local.ts` entries accept
  `providers: ['google', 'apple']`, matched by `auth_id` and never written
  to Postgres. Users without the field get Google. `providers` without an
  explicit `auth_id` is an error.
- **Web only.** iOS and Android show the buttons disabled until there is a
  development build.
- **The token travels in the `Authorization` header**, supplied by the API
  client's `getToken`. `login()` takes no argument.
- **`EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_URL`** turns the emulator on in the
  app. Unset means real Firebase.

## App behaviour

| Situation | Result |
| --- | --- |
| Sign-in and login succeed | Signed-in screen with the returned `userId` and a sign-out button |
| Page reload while signed in | Session restored by calling login again |
| Popup closed by the user | Back to the sign-in screen, no error |
| 403 `account_not_found` | "No Bandwich account for this user." |
| API unreachable or any other failure | A general error; the user can retry |

## Ownership split

### Protected (human-owned)

1. Verify the ID token and set the caller's identity in
   `apps/api/src/middleware/auth.ts`: **missing**. The middleware returns a
   fixed identity, so login succeeds or fails the same way whoever signs in.
2. Find a user by `auth_id`: present, `packages/db` `getUserIdForAuthId`.
3. List users that have an `auth_id`, for the emulator sync: delegated to AI
   on 2026-12-30, for this query only.

### Implementable (AI-owned)

Everything else above. None of it depends on item 1.
