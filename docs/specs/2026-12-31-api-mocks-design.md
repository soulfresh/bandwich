# API response fixtures and mocks

**Date:** 2026-12-31
**Status:** Approved and built on 2026-12-31

## Purpose

Make it easy to give a mobile test a realistic API response, and make a fake
response that no longer matches the API fail a check.

Today each test writes responses by hand, and `sign-in.test.tsx` replaces the
whole API client, so the client, its schemas and its error handling never run.
That is manageable while `login` returns one field. It will not be once
responses hold songs, setlists and members.

This adds a factory for each response, MSW handlers that serve them, and support
for both in `./bw gen api route`.

## Decisions

- **Everything lives in `packages/fixtures`.** Response factories reuse the row
  factories already there. The type check and the schema test keep them in step
  with the API, so they do not need to sit beside the schemas, and Faker and MSW
  stay out of packages the app ships.
- **MSW is a separate import**, `@bandwich/fixtures/msw`. The API tests, the
  database tests and `./bw db seed` use the main import and never load it.
- **Every route has a default success response.** A test overrides only what it
  is about. The cost, which we accept, is that a new call made by a screen is
  answered without any test mentioning it.
- **Factories choose their fields one by one.** They never spread a database row
  into a response, which would copy private fields.
- **Factories build JSON, not parsed values.** They are typed with `z.input`, so
  a date is a string, as the API sends it.
- **Mocks do not remember writes.** Creating something does not make it appear in
  a later list.

## Response factories

One file per route, at the same path as its schema:

```
packages/fixtures/src/
  api/index.ts
  api/health.ts            healthResponseFactory
  api/v1/index.ts
  api/v1/auth/index.ts
  api/v1/auth/login.ts     loginResponseFactory
  api/v1/auth/signup.ts    signupResponseFactory
```

```ts
export const loginResponseFactory = Factory.define<z.input<typeof LoginResponseSchema>>(() => ({
  userId: userFactory.build().id,
}));
```

They are exported from `@bandwich/fixtures` with the row factories. The signup
response is still empty, so its factory returns `{}`. Adding a required field to
the schema then fails `typecheck` in the factory.

A response that contains other objects builds them with their own factories. When
two responses share a shape, give the shape its own factory.

## Mocks

### `mockApi`

`src/msw/mock-api.ts` has one entry for each method of the API client, with the
same name:

```ts
export const mockApi = {
  login: mockRoute({
    method: 'post',
    path: '/v1/auth/login',
    status: 200,
    schema: LoginResponseSchema,
    factory: loginResponseFactory,
  }),
  // ...
};
```

Each entry makes MSW handlers:

```ts
mockApi.login();                               // success, built by the factory
mockApi.login({ userId });                     // the same, with some fields set
mockApi.login.error(403, 'account_not_found'); // the API's error envelope
mockApi.login.networkError();                  // no response at all
```

- `error()` takes an optional message, which defaults to the code.
- The body is built when the handler is made, not on each request, so fetching
  again returns the same data.
- Handlers match any host, so the API URL does not matter. Paths are written as
  MSW expects them: `/v1/bands/:bandId`.
- An entry keeps its `schema` and `factory` as properties, for the test below.

### `defaultHandlers()`

Returns one success handler for every entry in `mockApi`. New routes are included
without being listed.

Responses that must agree share objects. There is one for now, the current user,
whose ID the login response returns. When a second route returns the current
user, it uses the same object. Add shared objects only when a route needs them.

`defaultHandlers()` starts nothing, so Jest, Storybook and a future offline mode
can all use it.

## Mobile tests

`apps/mobile` gets `@bandwich/fixtures` and `msw` as `devDependencies`. The
server is in `src/testing/api-server.ts`, and `src/testing/setup-api.ts`, imported
by `jest.setup-after-env.ts`, runs it for every test:

1. Before all tests: start the server.
2. Before each test: call `seedFixtures()` with a fixed seed, then replace all
   handlers with a new `defaultHandlers()`. This also removes the last test's
   overrides.
3. After each test: fail it if any request had no handler, naming the method and
   URL.
4. After all tests: close the server.

Step 3 needs its own code. MSW's `onUnhandledFrame: 'error'` only makes the
`fetch` reject. The app treats that as a network failure and shows its usual
message, so a test could still pass.

The callback must throw to stop the request. In MSW 3 `defaults.error()` only logs,
and the request goes on to the network.

Two Jest settings make MSW work under `jest-expo` (found while building):

- `EXPO_PUBLIC_USE_RN_FETCH=1` keeps Node's `fetch`. Expo's needs native code, and
  MSW cannot intercept it.
- `fakeTimers.doNotFake` lists `nextTick`, `setImmediate`, `clearImmediate` and
  `queueMicrotask`. `renderRouter()` turns on fake timers, which otherwise stop
  Node's `fetch` from finishing.

Changes to existing tests:

- **`sign-in.test.tsx`** stops mocking `@/api`, so the real client runs. Firebase
  stays mocked at `@/services/auth`, and that mock gains `getIdToken`, which the
  client calls. The check that closing the popup does not call the API becomes
  the existing check that the sign-in button is still there: a login call would
  succeed by default and leave the screen.
- **`api.test.ts`** is unchanged. It checks the raw request.
- **`packages/api-client`** tests keep their fake `fetch`, for the same reason.

## Keeping mocks in step with the API

| Change | What fails |
| --- | --- |
| A response field is added, renamed or retyped | `typecheck`, in the factory |
| A value has the right type but the wrong format, such as an ID that is not a UUID | The schema test in `packages/fixtures` |
| A client method has no mock | `typecheck`, in `apps/mobile` |
| A route's URL or method changes | The mobile tests that call it, as a request with no handler |

- **The schema test** goes through every entry in `mockApi`, builds a response,
  converts it to JSON and back, and parses it with the entry's schema. New routes
  are covered without a new test.
- **The missing mock check** is in `src/testing/api-server.ts`:
  `mockApi satisfies Record<keyof ApiClient, unknown>`. It cannot be in
  `packages/fixtures`, because that would create a cycle: `fixtures` to
  `api-client` to `api`, whose tests use `fixtures`.

**What this does not catch:** a factory can fill a field with a valid value that
means the wrong thing. Only the API's own tests prove that a handler turns
database rows into the right response.

## The route generator

`./bw gen api route` also creates the factory and the mock. It asks nothing new.
For `POST auth/signup`:

- **Creates** `packages/fixtures/src/api/v1/auth/signup.ts`, with a factory that
  returns `{}`, and any missing `index.ts` files above it.
- **Adds to** `packages/fixtures/src/api/v1/auth/index.ts`: the export.
- **Adds to** `packages/fixtures/src/msw/mock-api.ts`: the imports and the entry,
  with the route's method, path and success status.

It follows the generator's existing rules:

- If the factory file exists, it stops before writing anything.
- If it cannot find the `mockApi` object, it does everything else, prints the
  lines to add by hand and exits with an error.
- The new files go through the same ESLint and Prettier steps.
- "Next" gains a step after filling in the schemas: fill in the factory.

A route in a new version gets its factory and mock too, although its client method
is still left to a person. Neither depends on the route being mounted.

In `packages/cli/src/route`, the factory's contents and the entry are templates,
and adding to `mockApi` is a new edit. The exports reuse `addExport`.

## Dependencies

- `packages/fixtures` adds `@bandwich/api-schemas`, `zod` (from the catalog) and
  `msw`. `api-schemas` depends only on `zod`, so this creates no cycle.
- MSW 3 and Faker 10 ship only ES modules. The Jest configurations that load them
  must transform them: `packages/config-jest/node.cjs` already does for Faker,
  and `apps/mobile/jest.config.js` did for neither.
- If pnpm blocks a build script from MSW, set it to `false` in `allowBuilds`
  unless the tests need it.

## Order of work

1. **Try MSW and Faker under `jest-expo`.** Prove that a mobile test can load both
   and that MSW answers a `fetch` made by the real client. Measure what loading
   them adds to the mobile test run. If this does not work, or is clearly too
   slow, stop and revisit this design.
2. Response factories, `mockApi`, `defaultHandlers()` and the schema test, for
   `health`, `login` and `signup`.
3. The mobile test setup, then `sign-in.test.tsx`.
4. The generator.
5. Documentation.

## Tests

- **`packages/fixtures`:** the schema test; a success handler, an override, an
  error and a network failure, each through a real `fetch`; the same body on a
  second request; and the same data after reseeding.
- **`apps/mobile`:** `sign-in.test.tsx` covers the setup. Check once by hand that
  a request with no handler fails its test.
- **`packages/cli`:** the new template and edit, including a missing `mockApi`
  object and an entry already there, and the command creating and changing the
  right files.
- No snapshots, and no checks on log output.

## Documentation

- `docs/conventions.md`: the `packages/fixtures` row, how mobile tests mock the
  API, and what the generator now writes.
- `docs/TODO.md`: this work, and the items left for later.
- `docs/specs/2026-12-31-route-generator-design.md`: a line pointing here.

## Out of scope

- **Running the app without a backend.** It would reuse `mockApi` and
  `defaultHandlers()`, but needs its own way to intercept requests. The web can
  use MSW's service worker. MSW 3 has no React Native entry point, so iOS and
  Android need another way in, probably the API client's `fetch` option. Sign-in
  without Firebase would need an answer too.
- **Storybook.** Stories can already import the factories. Handlers can be added
  when a story makes requests.
- Mocks that remember writes, and factories for request bodies.

## Ownership split

### Protected (human-owned)

Nothing is needed. This work adds no schema, SQL, migration, policy, database
test or data-access function. It reads the existing row factories and does not
change them.

### Implementable (AI-owned)

Everything above. Nothing waits on a missing dependency.

## Done when

- `./bw check` and `pnpm test` pass, and `./bw db seed` still works.
- `sign-in.test.tsx` runs the real API client.
- Each of these has been seen to fail as described, then undone: a new required
  response field, a badly formatted value, a missing mock, and a request with no
  handler.
- In a scratch copy, generating `GET bands/{bandId}` (user) and `POST bands`
  (user, 201) leaves `./bw check` and `pnpm test` passing with no edits.
