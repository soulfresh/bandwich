# Shared logging for the API and the mobile app

**Date:** 2026-12-30
**Status:** Approved in discussion on 2026-12-30

## Purpose

Replace `console.*` in `apps/api` and `apps/mobile` with one shared logger
that has levels, coloured output with objects anywhere in the message, and
JSON for Cloud Logging. Errors must be logged with enough detail to diagnose
them, and tied to the request that caused them. Test runs print no logs unless
asked to.

This spec replaces the plan in the "API logging with levels" section of
`docs/TODO.md` where they differ: no logging library, one request line of
our own instead of Hono's request logger, and `AsyncLocalStorage` instead of a
child logger per request.

## Decisions

- **No logging library.** `packages/logger` is about 300 lines of our own, with
  no dependencies. The redaction, error, colour, JSON and context rules here
  are ours whichever library sits underneath, which leaves a library only the
  time, the level and formatting objects. Consoles already format objects.
  Rejected: tslog 5 (its React Native build imports `node:module`, so Metro
  cannot bundle it for iOS without a workaround), pino (objects cannot stay in
  the middle of a message, and its browser version has no redaction), LogTape
  (React Native not listed in its docs), react-native-logs and consola (no
  documented redaction or built-in JSON).
- **Colour helpers, with the level as the method.** Not `['text', 'red']`
  tuples, which look like arrays being logged, and not a chain ending in
  `.log()`, which prints nothing if the ending is forgotten.
- **The helpers are our own**, a few lines styled like Chalk. Colour libraries
  put the codes in the string straight away, so plain output and JSON would
  have to strip them, and picocolors' browser version never adds colour.
- **The helpers use ANSI codes everywhere**, including browsers.
- **Format and colours are set explicitly**, never by detecting a terminal:
  `pnpm dev:api` pipes its output through `concurrently`.
- **`AsyncLocalStorage` holds request details, for logging only.** Values that
  affect behaviour, such as the user's identity, stay explicit in `c.var`.
- **A Firebase failure that is not about the token returns 503**, not 401.

## `packages/logger`

ES modules compiled to `dist/`, like `packages/api-client`. No Node-only
imports, so that Metro can bundle it.

```ts
const logger = createLogger({
  level: 'info',            // 'silent' | 'error' | 'warn' | 'info' | 'debug'
  format: 'pretty',         // 'pretty' | 'json'
  colors: true,             // ignored for 'json'
  context: () => undefined, // optional; fields to add to every line
  inspect: undefined,       // optional; turns an object into text
});

logger.info(red('Not found:'), song.id, blue.bold('retrying'));
logger.error('Failed to end the database pool', error);
logger.level = 'debug';
```

- **Methods:** `debug`, `info`, `warn`, `error`. Each takes any number of
  values. A line below `logger.level` is not formatted and `context` is not
  called. `level` can be read and changed at any time.
- **Colour helpers:** `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`,
  `gray`, each with `.bold`, plus `bold`. A helper returns a marked object, not
  a string, and the logger decides whether to colour it. Inside a template
  string it becomes its plain text, without colour.
- **Pretty format:** time, then the values in order. The colour of the time shows
  the level: gray for `debug`, blue for `info`, yellow for `warn`, red for
  `error`. `colors: false` produces no ANSI codes, and writes the level as a
  word after the time instead. Each level uses the console method of the same
  name, so that the level filter in a browser's DevTools works and iOS saves
  errors to disk.
- **What the console receives:** one string if every value is text. Otherwise
  a format string with `%o` for each object, followed by the objects: browsers
  read colour codes only in the format string, and this keeps objects
  expandable. With `inspect`, objects become text too, so the line is always one
  string. The API passes Node's `util.inspect`, because Node's console stops at
  two levels and drops colours when piped. The app passes one on iOS and
  Android, where Metro and the system logs garble a line of several values.
- **JSON format:** one object per line on stdout with `severity`, `message`,
  `time`, the context fields and, when an error is logged, `error`. Any more
  errors in the same call go in `errors`. `message`
  is all the other values joined with spaces, with objects as compact JSON.
  `warn` is written as `WARNING`, Cloud Logging's name for it.
- **Errors:** reduced to `name`, `message`, `stack`, `code`, `status`,
  `constraint` and `table`, in both formats and wherever the error appears in
  the arguments. `cause` and `AggregateError.errors` are reduced the same way,
  to a limited depth. Everything else is dropped, including PostgreSQL's
  `detail`, the client `pg-pool` attaches, and Firebase's `customData`. The
  names of dropped fields that had a value are listed under `omitted`, so that
  nothing disappears without a sign.
- **Other objects** are logged with all their fields, with no configuration,
  down to 8 levels deep. Only secrets are masked. An object that keeps its data
  elsewhere, such as `Headers`, shows its class name instead of `{}`, and binary
  data shows its size.
- **Redaction:** in both formats and at any depth, a value is masked if its
  name, ignoring case, `-` and `_`, ends in `password`, `token`, `secret`,
  `cookie` or `apiKey`, or is `authorization`, `privateKey`, `connectionString`,
  `jwt` or `signedUrl`. The field stays visible with the value `[redacted]`.
- **Never throws.** Circular objects, `BigInt` and throwing getters must not
  break the caller.

## What may be logged

This is guidance for log lines that stay in the code; the logger does not
enforce it beyond redaction and the error rule. Log chosen fields, not whole
objects. While debugging, log anything. Redaction is a safety net: it matches
field names, not values inside a sentence. It is the same in development.

| Rule | Examples |
| --- | --- |
| Never log | Passwords, tokens, `authorization` and cookie headers, keys, signed URLs, request bodies, Firebase `User` objects |
| Log an ID instead | Band content: songs, charts, annotations, setlists, recordings |
| Fine to log | Names, emails, user, band and request IDs, `authId`, method, path, status, timing, error codes and stacks |

An error message can still contain a value. That is accepted.

## API

### Settings

`src/logger.ts` creates the one logger from the environment.

| Variable | Default in code | `.env.development` |
| --- | --- | --- |
| `LOG_LEVEL` | `info` | `debug` |
| `LOG_FORMAT` | `json` | `pretty` |
| `LOG_COLOR` | `false` | `true` |

A deployed API sets none of them. An unrecognised value falls back to the
default in code. For a log file in development, set `LOG_COLOR=false`.

### Request details

- Hono's `requestId()` middleware creates the ID, or keeps a valid incoming
  `X-Request-Id`, and returns it in that response header. CORS exposes the
  header to the web app.
- Middleware registered first on the root app runs the rest of the request in
  an `AsyncLocalStorage` holding the request ID, method and path. The logger's
  `context` reads it, so every line logged during a request has these fields.
- Lines logged outside a request have none of them.
- **Shared connections.** An event from a pooled database connection can carry
  the details of the request that opened it, not the one using it. So:
  - the `error` listener in `db/transaction.ts` is bound to the current request
    with `AsyncLocalStorage.bind()`;
  - the pool's `error` listener in `db/connection.ts` logs with no request
    details.

### Request line

One line when each request finishes, replacing Hono's logger and the
`enableLogging` parameter of `createApp`:

```
POST /v1/auth/login 401 invalid_or_expired_token 12ms
```

- The path never includes the query string.
- The error code appears for every response that uses the error envelope,
  including validation failures and 404s.
- Level `info`, except `/health` and `OPTIONS` requests, which are `debug`.

### Errors

`onError` logs every response of 500 or above at `error`, with the error,
including `ApiHttpError` and `HTTPException`. A 4xx has only its request line.
`ApiHttpError` accepts 503.

### Token verification

| Case | Response | Logged at |
| --- | --- | --- |
| Expired, malformed, wrongly signed or revoked token, disabled or unknown user, no `uid` | 401 `invalid_or_expired_token` | `info` |
| Anything else: public keys cannot be fetched, bad configuration, emulator down | 503 `auth_unavailable` | `error` |

The request is refused in both cases, and the response never includes
Firebase's message.

`firebase-admin` 14.6 reports a failed key fetch as `auth/argument-error`, the
same code as a malformed token. Only the message tells them apart, and it
differs by failure: Google answering with an error, and Google not being
reachable at all. Both must return 503. Tests using the real Admin SDK cover
each one, to protect the match against upgrades. An `auth/argument-error` we do
not recognise is a 401, as today.

For a token whose payload is not JSON, or is `null`, the SDK throws a plain
error with no code. That is a 401 too, logged with a fixed message, because the
SDK's error can quote the payload.

### Other calls

| File | Level |
| --- | --- |
| `index.ts` (listening), `shutdown.ts` (signal received) | `info` |
| `shutdown.ts` (failures and forced exit) | `error` |
| `db/connection.ts`, `db/transaction.ts` (connection errors) | `error` |
| `middleware/requireUser.ts` (no user for `authId`) | `info` |

Shutdown lines must be written before a forced exit.

## Mobile app

`src/services/logging/index.ts` creates the logger, always in the pretty format. On iOS and
Android, objects are logged as indented JSON.

The level is `debug` in every build, so the logging rules above matter most
here: anyone can open a browser console. Colours are on, except in production
iOS and Android builds. iOS does not keep `debug` lines and holds `info` and
`warn` only in memory, so on a device these levels help while the logs are
being streamed, not afterwards.

`LOG_LEVEL` overrides the level under Jest only. `session.tsx` logs sign-in
failures with `logger.warn`; the error rules above keep tokens out of it.
There is no colour toggle in the app.

`logger.extend(prefix, color)` returns a logger whose lines start with
`[prefix]`, or have a `scope` field in JSON. It always follows the main logger's
level. The app has `authLogger` (`[auth]`) and `apiClientLogger`
(`[api-client]`), which logs each request at `debug`.

## Tests

- Jest setup files in `apps/api` and `apps/mobile` set `LOG_LEVEL` to
  `silent`. In the API they also set `LOG_FORMAT` to `pretty` and `LOG_COLOR`
  to on, or off when `CI` is set. Values from the shell win.
- `LOG_LEVEL=debug pnpm --filter @bandwich/api test auth.test` shows the logs
  for a run. `turbo.json` declares the three variables and `CI` for `test`, so
  the root `pnpm test` passes them on.
- `withLogs(fn, level = 'debug')` in `apps/api/src/testing/` shows the logs for
  part of a test, and restores the level even if `fn` throws.
- Only `packages/logger` tests logging. App tests do not check log lines, so
  rewording one never fails a test.
- `packages/logger` tests cover: value order, colours on and off, JSON fields,
  chosen error fields, redaction, circular and `BigInt` values, and changing
  the level.
- API tests cover: overlapping requests keep their own details; the response to
  each token verification case; surviving both kinds of connection error.

## Order of work

1. `packages/logger`.
2. The API.
3. The mobile app.
4. `docs/conventions.md` and `docs/TODO.md`.
5. Check by hand in the web app and the iOS simulator. In Chrome, check the
   level filter, and whether the file link beside a line can be made to skip the
   logger with the ignore list.

Also check how production web logs look in Safari and Firefox, which may show
ANSI codes as text. This does not block the work.

## Out of scope

- Mobile error reporting (its own item in `docs/TODO.md`).
- Sorting database errors into 503 and 500, and retries (step 5 of the TODO).
- Linking to Cloud Trace, log-based alerts, and log retention settings.
- `console` output in `packages/cli` and `packages/db` scripts.

## Ownership split

### Protected (human-owned)

No schema, SQL, migration, policy, database test or data-access function is
needed. Two protected areas are touched, and the human delegated all of this
work to AI on 2026-12-30, for this spec only:

1. Token verification in `apps/api/src/middleware/auth.ts`: present. Changes
   the response for Firebase failures and the log lines, not who is accepted.
2. Connection and transaction code in `apps/api/src/db/`: present. Changes the
   log lines and the tests that check them. Transaction behaviour and pool
   settings do not change.

### Implementable (AI-owned)

Everything else above. Nothing waits on a missing dependency.

## Done when

- `pnpm test` prints no API or mobile logs; `LOG_LEVEL=debug` and `withLogs`
  show them.
- No `console.*` call is left in `apps/api/src` or `apps/mobile/src` outside
  tests.
- Every 5xx response has an `error` line with its request ID.
- Colours and levels match the tables above, checked by running the API, the
  web app and the iOS simulator.
