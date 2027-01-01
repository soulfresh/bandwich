# API route generator

**Date:** 2026-12-31
**Status:** Approved and built on 2026-12-31

## Purpose

`./bw gen api route` asks a few questions and creates a new API route: its
handler, its schemas, its test and its client method, all wired up. The result
compiles, passes the tests and answers 501 until someone implements it.

It writes the pattern described in `docs/conventions.md` and built in
`docs/specs/2026-12-31-api-rpc-design.md`. Read both first. `login` is the
reference example: `apps/api/src/routes/v1/auth/login.ts`,
`packages/api-schemas/src/v1/auth/login.ts` and
`packages/api-client/src/client.ts`.

**Extended on 2026-12-31:** it also creates a response factory and a mock. See
`docs/specs/2026-12-31-api-mocks-design.md`.

## Decisions

- **Add to files, never rewrite them.** The route lists, schema indexes and
  client stay ordinary code that people edit. The generator inserts lines at
  positions found by parsing the file with TypeScript, not by matching text or
  relying on marker comments.
- **Who may call the route has no default.** It is an authorization decision,
  so it must be chosen each time, or given as a flag.
- **A new route answers 501 `not_implemented`.** It is served as soon as it is
  listed, and a 200 with an empty body would look like success. A
  `test.failing` case records the missing behaviour and turns red once it
  works.
- **Public routes can be picked, but are not supported yet.** Where they go is
  undecided: everything under `/v1` runs the auth middleware. Picking `public`
  stops with a message that says so, which raises the decision when the first
  public route is needed.
- **No separate schema generator.** The schema code is its own function, so a
  command can be added later if it is wanted.
- **Prompts use `@inquirer/prompts`.** It has the input and select prompts needed
  and supports Node 26. The `prompts` package was last published in 2023.

## The command

```
./bw gen api route [path] [options]
```

Anything not given is asked for, in the order below. The summary and description
come before the method and access, because they help to choose both. Without a terminal, a missing answer is an
error that names the flag, so scripts never hang.

| Question | Flag | Rules |
| --- | --- | --- |
| Path | `[path]` | Such as `auth/signup` or `bands/{bandId}`. Leading and trailing slashes are ignored. Fixed segments are kebab-case, parameters are camelCase. May start with a version, see below. |
| Version | `--api-version` | Select: the existing `v<n>` folders in `apps/api/src/routes`, newest first, then "New version (v<n+1>)". Not asked if the path has one. |
| Summary | `--summary` | Required. |
| Description | `--description` | Required. |
| Method | `--method` | Select: POST, GET, PUT, PATCH, DELETE. |
| Who may call it | `--access` | Select with no default: `public` (anyone; not supported yet, see below), `private` (a valid token) or `user` (a valid token and a user in our database). |
| Name | `--name` | camelCase. Used for the exported route, the client method, the schema names and the file name. Must not already be a client method. |
| Success status | `--status` | 200, or 201 for POST. Asked only for POST; 200 by default. |

A second route for the same version, method and URL is an error that names the
file of the first, because only one of them would ever run. Parameter names do
not matter: `/bands/{id}` and `/bands/{bandId}` are the same URL.

The name defaults to the last segment in camelCase (`auth/signup` gives
`signup`) when the path has at least two fixed segments and ends in one.
Otherwise there is no default, because `bands` alone does not say whether the
route lists or creates.

### A version in the path

`v1/auth/signup` and `auth/signup` both work, so nobody has to remember which
to type. The prompt and `--help` say so:
`Path, with or without the version (auth/signup or v1/auth/signup)`.

- A first segment of `v<n>` is taken as the version and removed from the path.
  Folders, names and the route's `path` are worked out from what is left.
- The version must exist or be the next one. Anything else, such as `v5` when
  only `v1` exists, is an error that lists the choices. The same goes for
  `--api-version`.
- If the path and `--api-version` disagree, it is an error. If they agree, it is
  not.

### Choosing `public`

From the prompt or the flag, `public` stops the command at once, before any
further question. It writes nothing and exits with an error:

```
Public routes are not supported yet.

We have not decided where they go. Everything under /v1 runs the auth
middleware, so a public route needs a place outside it. Decide that first
(apps/api/src/app.ts mounts the routes), then add support to this generator.
```

### File names

- The folder is the path's fixed segments.
- The file is the name in kebab-case. If that equals the last fixed segment, the
  segment is not repeated as a folder.

| Method and path | Name | File under `v1/` |
| --- | --- | --- |
| `POST auth/signup` | `signup` | `auth/signup.ts` |
| `POST bands` | `createBand` | `bands/create-band.ts` |
| `GET bands/{bandId}` | `getBand` | `bands/get-band.ts` |
| `GET bands/{bandId}/members` | `listMembers` | `bands/members/list-members.ts` |

This allows several methods on one URL. The schema file has the same path in
`packages/api-schemas/src`.

## What it creates

For `POST auth/signup`, private, 201:

**`packages/api-schemas/src/v1/auth/signup.ts`**

- `SignupRequestSchema`, for POST, PUT and PATCH: `z.object({})`.
- `SignupParamsSchema`, if the path has parameters: one `z.string()` each.
- `SignupResponseSchema`: `z.object({})`.
- The inferred type of each.

**`apps/api/src/routes/v1/auth/signup.ts`**

```ts
const route = createRoute({
  method: 'post',
  path: '/auth/signup',
  tags: ['Auth'],
  summary: '...',
  description: '...',
  request: {
    body: { content: { 'application/json': { schema: SignupRequestSchema } }, required: true },
  },
  responses: { /* below */ },
});

export const signup = definePrivateRoute({
  route,
  handler: () => {
    throw new ApiHttpError(501, 'not_implemented', 'Not implemented');
  },
});
```

The tag is the first fixed segment, capitalised. Parameters go in
`request.params`. Responses use `ErrorEnvelopeSchema`, with login's
descriptions where it has them:

| Status | When |
| --- | --- |
| 200 or 201 | Always; the response schema |
| 400 | The route has a body or parameters |
| 401, 503 | Always; from the token check |
| 403 | `user` routes; from the user check |
| 500 | Always |

501 is left out, because it is temporary.

**`apps/api/src/routes/v1/auth/signup.test.ts`**, through `createApp()`:

- The route is in `/openapi.json`, which proves that it is listed. (Corrected
  while building: the 401 below does not prove it, because the auth middleware
  answers 401 for every path under `/v1`, listed or not.)
- A request without a token gets a 401.
- `test.failing`: a request with a valid token gets the success status. Its body
  is typed (`const body: SignupRequest = {}`), so adding a required field to
  the schema makes `typecheck` point at the test.

User routes need a fake pool that finds the caller. Add a helper for it to
`apps/api/src/testing/`, taken from `login.test.ts`, and use it in both. Without
it a user route's test would get a 403 for ever and never turn red.

## What it adds to

1. **`apps/api/src/routes/v1/index.ts`**: the import, and the name at the end of
   `privateRoutes` or `userRoutes`.
2. **`packages/api-schemas/src/v1/auth/index.ts`**: the export. Missing folders
   get an `index.ts`, exported from the one above.
3. **`packages/api-client/src/client.ts`**: the imports, a method in the
   `ApiClient` interface, and its implementation in the object that
   `createApiClient()` returns.

```ts
signup(body: SignupRequest): Promise<SignupResponse>;
signup: (body) => parse(client.v1.auth.signup.$post({ json: body }), SignupResponseSchema),
```

Parameters come before the body: `updateBand(params, body)`. A segment that is
not a valid identifier uses brackets: `client.v1.bands[':bandId'].$get(...)`.

`OkBody` in `client.ts` only understands 200 today. Change it by hand, as part
of this work, to accept 200 and 201.

An entry that is already there is not added twice.

### A new version

The generator creates `routes/v2/index.ts` with both lists and the same folders
in `api-schemas`. It does not edit `app.ts`, because mounting decides which
checks run. The client cannot call a route that is not mounted, so the
generator leaves `client.ts` alone, skips `./bw gen routes`, and prints the
mounting step and the client lines to add. The new 401 test fails until the
version is mounted.

A name can be used once across versions, because schemas are exported from one
index. For a name in use, suggest adding the version: `loginV2`.

## Order of work, and failures

1. Collect and check every answer.
2. Stop before writing anything if a file it would create exists.
3. Work out every new and changed file in memory.
4. Write them, then run ESLint's autofix and Prettier on those files only.
5. Run the `./bw gen routes` step.
6. Print the files created and changed, and what to do next: fill in the
   schemas, then the handler, then remove `.failing`.

- **A place to insert cannot be found** (someone restructured the file): do
  everything else, print the exact lines to add and where, and exit with an
  error.
- **Step 4 or 5 fails:** keep the files, print the tool's output and the list of
  files, and exit with that error. Nothing is rolled back; the changes are
  visible in `git diff`.
- **Ctrl-C at a prompt:** exit without writing and without a stack trace.

## Structure in `packages/cli`

| Unit | Job |
| --- | --- |
| Answers | Check the path, name and other values, and derive file paths and names. Pure. |
| Templates | Answers in, contents of the new files out. Pure. |
| Edits | Source text and an entry in, new source text out, or "not found". The only unit that uses the TypeScript API. Pure. |
| Prompts | The only unit that imports `@inquirer/prompts`, loaded only when something must be asked. |
| Command | Reads and writes files and runs the steps. |

- `typescript` moves to `dependencies` in `packages/cli`. The edits need its
  JavaScript API, which is one more reason for the existing pin to 6.x.
- `cli.ts` uses `parseAsync()`, because the command is asynchronous.
- Imports keep their `.ts` extension, and only erasable TypeScript is allowed.

## Tests

- **Answers:** the tables above, each rejected input, and a version given in the
  path, in the flag, in both, and in neither.
- **Templates:** each status, access and method rule, by checking for the
  relevant property. No snapshots.
- **Edits:** adding to an empty list and to one with entries, an entry already
  there, single-line and multi-line lists, and a missing list.
- **Command:** against a temporary folder with small copies of the edited files:
  nothing is written if a file exists or `public` is chosen, a missing list still
  creates the files,
  and a new version leaves `app.ts` and `client.ts` alone.
- Prompts are passed in, so tests answer them without a terminal.

The generated code is checked by hand once, listed under "Done when". Building
the whole API inside a unit test would be too slow.

## Already checked

In a copy of the repo on 2026-12-31, with hand-written files in the shape above:

- The handler that only throws compiles for private and user routes.
- A route with parameters is callable as `client.v1.bands[':bandId'].$get()`.
- With `OkBody` accepting 201, the right schema compiles and the wrong one does
  not.
- The three outcomes in the test (401, 501, and `test.failing`) behave as
  described.

Not checked: running `@inquirer/prompts`, and editing files through the
TypeScript API.

## Documentation

- `docs/conventions.md`: use `./bw gen api route` to add a route.
- `README.md`: the command.
- `docs/TODO.md`: the generator now comes before signup, which becomes its first
  real use.

## Out of scope

- The signup route itself.
- Generating public routes, until it is decided where they go.
- Query parameters, and responses with no body such as 204. Add these to a
  generated route by hand.
- Renaming and deleting routes.

## Ownership split

### Protected (human-owned)

No schema, SQL, migration, policy, database test or data-access function is
needed. One protected decision is involved:

1. Who may call a route: present, in `define-route.ts` and the route lists. The
   generator records the human's answer and never chooses or suggests one.

Generated handlers contain no data access. The test helper for user routes is
the existing fake from `login.test.ts`, moved; it checks no database behaviour.

### Implementable (AI-owned)

Everything above. Nothing waits on a missing dependency.

## Done when

- `./bw check` and `pnpm test` pass.
- In a scratch copy, generating each of these leaves `./bw check` and
  `pnpm test` passing with no edits: `POST auth/signup` (private, 201),
  `GET bands/{bandId}` (user) and `PATCH bands/{bandId}` (user).
- There, making the signup handler return a valid 201 turns its `test.failing`
  case red.
- Generating the same route again changes nothing and says why.
- The prompts have been run once in a real terminal, including Ctrl-C.
