# Typed API client with Hono RPC

**Date:** 2026-12-31
**Status:** Approved and built on 2026-12-31

## Purpose

`packages/api-client` writes each call's URL, method and response schema by
hand, so renaming a route still compiles and then fails with a 404. Replace
those calls with Hono's typed client, `hc`, which reads them from the API's
own type. Change how routes are registered so that this type exists.

This also gives the planned route generator a fixed pattern to write. The
generator has its own spec, written after this work and after signup has been
built by hand in the new shape.

## Decisions

- **Route lists replace `register<Name>(app)`.** Each route file exports its
  route and handler together. Lists of them are mounted in `app.ts`. The old
  functions returned nothing, which left `hc` with no routes to see.
- **The app type is part of the route's definition.** A route is public,
  private (valid token) or user (valid token and an existing user). Mounting
  one on an app that provides less must not compile.
- **Lists are ordinary code, not generated.** There is no folder scanning and
  no build step for routing. `hono-file-router` and HonoX were rejected.
- **Schemas move to `packages/api-schemas`.** The API needs them at runtime and
  `api-client` needs the API's type, so keeping them in `api-client` would make
  the two packages depend on each other.
- **`api-client` keeps named methods.** The app still calls `api.login()`.
  Every response is still validated at runtime, because an installed app can
  call a newer API.
- **No watcher for the API's types.** `./bw gen routes` refreshes the route types on demand.

## Packages

```
api-schemas  <-  api  <-  api-client  <-  mobile
     ^                        |
     +------------------------+
```

`api-client` lists `@bandwich/api` in `devDependencies`, because it imports
only its type, and `hono` and `@bandwich/api-schemas` in `dependencies`. Turbo
then builds the API before `api-client`.

### `packages/api-schemas`

One file per route, at the same path as its handler:

```
src/
  index.ts           re-exports everything
  errors.ts          ErrorEnvelopeSchema
  health.ts          HealthResponseSchema
  v1/index.ts
  v1/auth/index.ts
  v1/auth/login.ts   LoginRequestSchema, LoginResponseSchema
```

- Each schema is exported with its inferred type, as today.
- `AuthSessionRequest` and `AuthSessionResponse` become `LoginRequest` and
  `LoginResponse`. Their shapes do not change.
- The package is set up like `api-client`: compiled to `dist/`, `zod` as its
  only dependency. The existing schema test moves with the schemas.

## API

### Defining a route

`src/define-route.ts` exports `definePublicRoute`, `definePrivateRoute` and
`defineUserRoute`. Each takes `{ route, handler }` and returns it unchanged.
They differ only in the context type the handler gets.

```ts
// src/routes/v1/auth/login.ts
export const login = defineUserRoute({
  route: createRoute({ /* as today */ }),
  handler: async (c) => c.json({ userId: c.var.user.id }, 200),
});
```

### Listing and mounting

```ts
// src/routes/v1/index.ts
export const privateRoutes = [] as const;
export const userRoutes = [login] as const;
```

`as const` is required. Without it the list's type is widened, and `hc` loses
the routes without an error where the list is written.

`mount(app, routes)`, also in `src/define-route.ts`, wraps the library's
`openapiRoutes()`. The wrapper is needed because `openapiRoutes()` types
handlers as `any` and so accepts a user route on the public app.

`createApp()` mounts the lists and returns the app that results:

```ts
const userApp = mount(createUserApp(connection), userRoutes);
const privateApp = mount(createPrivateApp(connection), privateRoutes).route('/', userApp);
const routes = mount(app, [health]).route('/v1', privateApp);
```

- Its `OpenAPIHono` return annotation is removed, because it hides the routes.
- Routes are still mounted on the inner apps before `.route()` is called.
- Middleware, its order, CORS, error handling, `/openapi.json` and `/docs` do
  not change.
- `routes/v1/auth/index.ts` is deleted. `PrivateApp` and `UserApp` are deleted
  if nothing uses them.

### Exporting the type

`src/app-type.ts` exports `AppType`, the return type of `createApp`. The
package exports only that, as `@bandwich/api/app-type`, and only its types. No
other package can import server code from the API.

## Client

`createApiClient()` keeps its options, its explicit `ApiClient` interface and
its methods. The interface keeps the API's types, and the `pg` types they
import, out of the mobile app.

```ts
login: () => parse(client.v1.auth.login.$post({ json: {} }), LoginResponseSchema),
```

`parse(call, schema)`:

- Requires a schema whose output matches the route's 200 response. The wrong
  schema does not compile.
- Throws `ApiError` as today: the server's code and message for an error
  envelope, `http_error` for any other non-2xx response, and
  `invalid_response` when a 2xx body does not match the schema.

Existing behaviour that must be kept: trailing slashes on `baseUrl` are
ignored, `getToken` is called for each request, the bearer token and
`accept: application/json` are sent, and a custom `fetch` is used if given.

## CLI and local development

- `./bw gen routes` builds `@bandwich/api-client`, and through Turbo everything
  it depends on, including the API. A client call that no longer matches a
  route fails that build. It needs neither Docker nor a database.
- `./bw gen types` does not change.
- `pnpm dev:api` gains a watcher for `api-schemas` and keeps the one for
  `api-client`, so edits to either appear on their own. It also refreshes the
  route types once at the start. If that fails, the server still starts.
- `./bw dev mobile` builds the API too, because Turbo builds everything the app
  depends on. Unchanged packages come from Turbo's cache.

## Tests

- `login.test.ts` and `health.test.ts` keep their assertions. The login test
  that builds an app without middleware uses `mount(app, [login])`.
- `define-route.test.ts` has `@ts-expect-error` cases for a user route on the
  private and public apps, and a private route on the public app. `typecheck`
  fails if one of them starts compiling.
- `client.test.ts` keeps its assertions, plus a case for a trailing slash on
  `baseUrl` if there is none.
- `./bw gen routes` gets a test like the one for `gen queries`.

## Documentation

- `docs/conventions.md`: the package table, the API and client section (route
  lists instead of `register<Name>`, `as const`, where schemas live), and
  `./bw gen routes`.
- The same file gains the rules for backward-compatible responses now in
  `docs/TODO.md`: new fields are safe; never use `z.strictObject()` for a
  response; removing, renaming or retyping a field, making it nullable, or
  adding an enum value breaks installed apps.
- `README.md` (packages and `dev:api`) and the finished items in
  `docs/TODO.md`.

## Already checked

Tried in a copy of the repo on 2026-12-31 with `health` and `login`:

- Renamed routes, wrong methods, wrong schemas and wrong app types all fail to
  compile.
- All API and client tests pass, with only the login test's setup changed.
- `api-client` type checking went from 0.51s to 0.64s. The mobile app loads no
  extra files.
- An esbuild bundle of `api-client` contains no server code.

Not checked in the copy: bundling with Metro, and the mobile app's tests. The
real change covered both; the app's Jest config has to transform `hono`.

## Out of scope

- The route generator, and the signup route.
- Requiring a minimum app version, and a committed `openapi.json` checked by
  CI. Both stay in `docs/TODO.md`.
- A `/v2`.

## Ownership split

### Protected (human-owned)

No schema, SQL, migration, policy, database test or data-access function is
needed. One protected area is touched,
and the human delegated it to AI on 2026-12-31, for this spec only:

1. Which checks run before which route, in `apps/api/src/app.ts`: present. How
   routes are attached changes. The middleware, its order, and the app type of
   `health` (public) and `login` (user) do not.

### Implementable (AI-owned)

Everything else above. Nothing waits on a missing dependency.

## Done when

- `./bw check` and `pnpm test` pass.
- Changing the path of `login` and running `./bw gen routes` fails in
  `api-client`.
- `/openapi.json` is the same as before the change, apart from ordering.
- Signing in works on the web app through `./bw dev all`, and the static web
  export builds.
