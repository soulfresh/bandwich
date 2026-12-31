# Auth Flow

How a user gets from "Sign in" to a Bandwich account.

## Key ideas

- **Firebase** proves who the user is and whether their email is verified.
- **Our database** decides whether they have a Bandwich account.
- Our `users.auth_id` holds the Firebase uid. Users are always looked up by uid,
  never by email.
- Firebase owns the emails and our database copies them. If `login` or `signup`
  succeeds, our email matches Firebase.
- Our `users.auth_id` is null for a user who was invited but has not signed up.
  This allows us to automatically associated a user with a band when they first
  signup/login without having to go through a specific URL.
- "Sends token" means `Authorization: Bearer <Firebase ID token>`. The uid and
  email come from that token, never from the request body.

## First visit

- User signs in with a provider (Google, Apple, email) via Firebase
- App sends token to `POST /v1/auth/login`
  - responds with `403 account_not_found`
- App automatically sends token to `POST /v1/auth/signup`
  - email is not verified: the API has Firebase send a verification email to the
    address in the token, then responds with `403 email_not_verified`. Go to
    [Email not verified](#email-not-verified).
  - email is verified: responds with `400 name_required` and a suggested name.
    Go to [Confirm name](#confirm-name).

### Email not verified

Mostly email sign-ups. Google and Apple emails normally arrive verified.

- App shows a "check your email" screen. The API has already sent the email.
  - to resend it, the app sends the token again to the `/v1/auth/signup`
    endpoint that responded with `email_not_verified`
- User clicks the link in the email, which opens a page hosted by Firebase that
  marks the email as verified
- User clicks "Continue" on that page, which opens `/email-verified` in our app
  - the API sets this address (`continueUrl`) when it has Firebase send the
    email
  - if the user is not signed in there (they opened the email on another device
    or browser), the app asks them to sign in, which starts again at
    [First visit](#first-visit) with a verified email
- For cases where the user does not cick "Continue" after verifying, the app
  checks with Firebase whether the email is verified, because Firebase does not
  notify it
  - when: `/email-verified` opens, the "check your email" screen regains focus,
    the user clicks "I've verified my email" on that screen or the user
    refreshes the page.
  - if a check is already running in this tab, ignores the new trigger. For
    example, clicking the button can also focus the window, which would
    otherwise start two checks and call `signup` twice.
  - two open tabs can still both call `signup`. That is safe, because no user is
    created until a name is sent, and if both tabs send one, the second gets the
    existing `userId`.
  - calls `user.reload()`, then reads `user.emailVerified`
  - still false: stays on the "check your email" screen
  - true: gets a new token with `getIdToken(true)`, because the old one still
    says the email is unverified
- App sends the new token to `/v1/auth/login`
  - new user: `login` still responds with `403 account_not_found`, because no
    user is created until the email is verified. Continues as in
    [First visit](#first-visit), and this time `signup` gets past the email
    check.
  - existing user with a new email: continues as in
    [Return visit with a new email](#return-visit-with-a-new-email)

### Confirm name

Every new user does this, because their band may know them by a different name
than Google or Apple does.

- App asks the user to confirm their name, prefilled with the suggested name
  - invited user: the name from the invitation
  - otherwise: the name in the token, or blank if there is none
- App sends token and name to `/v1/auth/signup`
  - if another user in our database has the email, first follows
    [Email is already taken](#email-is-already-taken)
  - creates the user with the confirmed name
  - responds with `200 { userId }`. **User is signed in, done.**

## First visit, invited user

- Same steps as [First visit](#first-visit), except that the last call to
  `signup` finds an invited user with the token's verified email
  - `/v1/auth/signup` links that user to the Firebase uid instead of creating a new one
  - replaces the name from the invitation with the confirmed name

## Return visit

- App gets a token from Firebase, which remembers the user, or the user signs in
  again
- App sends token to `/v1/auth/login`
  - responds with `200 { userId }`. **User is signed in, done.**

## Return visit with a new email

- App sends token to `/v1/auth/login`
- `/v1/auth/login` finds the user by uid and sees that the token's email differs from
  `users.email`
  - new email is verified and unused: updates `users.email` and responds with
    `200 { userId }`. **User is signed in, done.**
  - new email is not verified: keeps the old email, has Firebase send a
    verification email to the new address, then responds with
    `403 email_not_verified`. Go to [Email not verified](#email-not-verified).
    - this is checked first. The response never says whether the email is taken,
      so a stranger cannot find out who has an account.
  - new email is verified but another user in our database has it: follows
    [Email is already taken](#email-is-already-taken), then responds with
    `200 { userId }`. **User is signed in, done.**
  - token has no email: keeps the old email and responds with `200 { userId }`.
    **User is signed in, done.**

## Email is already taken

`login` and `signup` both do this when the token's verified email is on another
user's row. Firebase allows only one account per email, so that row is out of
date.

Example: a user has two accounts, A and B. In Firebase they change A from
`first@` to `third@`, then B from `second@` to `first@`. They log in to B before
A, so our database still has `first@` on A.

- API asks Firebase for the current email of both accounts, by uid
  - this includes the user signing in, because a token can be up to an hour old
- Firebase says A has `third@` and B has `first@`
- If another user in our database has `third@`, API asks Firebase about that user
  too, and so on
  - ends at an email that no other user in our database has, or at a user we
    already asked about (two users swapped emails)
- API saves every email Firebase returned in one transaction, then `login` or
  `signup` continues

Only emails change. Users are looked up by uid and never merged, so nobody gains
access to another user's account.

If it cannot be resolved, nothing is saved:

- Firebase cannot be reached: responds with `503 auth_unavailable`
- Firebase has no account for one of the uids, or its email is missing or
  unverified: logs the user IDs and responds with `409 email_conflict`. Support
  has to fix it. The settings below should prevent this.
- The email belongs to an invitation and the user already has an account: not
  designed yet. Decide this with band membership.

### What this relies on

- Firebase is set to one account per email address
- Users cannot delete their own Firebase account
- Changing an email in our app uses `verifyBeforeUpdateEmail()`, so Firebase
  never switches to an unverified email

## When something goes wrong

- `401` from either endpoint: the token is missing, invalid, or expired. User
  signs in again.
- `503 auth_unavailable` from either endpoint: Firebase could not be reached.
  App offers a retry.
- `409 email_conflict` from either endpoint: our emails could not be matched to
  Firebase. App asks the user to contact support.
- `signup` called twice (double tap, retry): responds with `200` and the
  existing `userId`.
