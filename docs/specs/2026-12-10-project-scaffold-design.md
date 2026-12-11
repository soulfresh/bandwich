# Project Scaffold Design

**Date:** 2026-12-10
**Status:** Draft, awaiting review

## Purpose

Create the Bandwich monorepo with every package the project is known to need,
wired together so that later work is "add a file" rather than "add a
package." The scaffold proves the toolchain, not the product. No feature,
no database schema, and no real authentication flow is built here.

Hosting decisions are recorded in `docs/decisions/0001-hosting-platform.md`.
The stack decisions below were made in discussion on 2026-12-10 and are
recorded here because this spec depends on them.

## Decisions

| Area | Decision | Reasoning |
| --- | --- | --- |
| Repository | Turborepo monorepo, pnpm workspaces, TypeScript, Node 26 (Active LTS as of 2026-12-10) | One repo for app, API, and shared packages; standard tooling for the owner's background. |
| TypeScript version | Pin TypeScript 6.x; revisit 7.x once it ships a programmatic API | TypeScript 7.0 (the Go-native compiler) has no programmatic API, so typescript-eslint and ts-jest cannot load it yet. Typechecking is `tsc --noEmit`; tests transpile with SWC, which does not depend on the TypeScript version. |
| UI | One Expo app with Expo Router targeting iOS, Android, and web | Single codebase; the app is authenticated and has no SEO need, so web-specific rendering is not required. |
| Web deployment | Static export, no Expo server | Pre-rendering authenticated screens adds a hop without removing one. Mobile must call the API directly anyway, so web does the same and shares one data layer. |
| Backend | Standalone Hono API on Node, deployed to Cloud Run. Next.js dropped. | Small surface, long-lived process for connection pooling, nothing hidden between the API and PostgreSQL. Hono over Fastify for size and first-party Zod and OpenAPI support. |
| API style | REST with Zod schemas; OpenAPI generated from them | Explicit, inspectable contract that keeps the authorization boundary visible. tRPC rejected because it hides the seams the owner wants to learn. |
| Type sharing | Zod schemas in `@bandwich/api-client` consumed by both app and API | One source of truth for request and response shapes. Direction of database-to-TypeScript type generation is a separate, open, human-owned decision. |
| Auth | Firebase Auth via the Firebase JS SDK; Google and Apple providers; API verifies ID tokens with the Firebase Admin SDK | JS SDK runs on web and in Expo Go. React Native Firebase rejected because it has no web support and requires development builds. Email/password deferred. |
| Component library | React Native Reusables with NativeWind | Owner's choice; Tailwind idiom accepted. |
| Storybook | Storybook web via react-native-web | Faster for component work and matches the static web target. On-device Storybook optional later. |
| Test runner | Jest everywhere via `jest-expo` and a shared preset | One runner reduces cognitive load. Vitest with React Native is community-supported only. |
| Local database | Docker Compose PostgreSQL for the dev environment | Per the ADR. Test-time database lifecycle (for example Testcontainers) is decided in the database testing project. |
| Formatting and lint | ESLint flat config, Prettier, Husky, lint-staged | Shared from config packages. |
| CI | GitHub Actions on pull requests | Lint, typecheck, test. Deployment pipelines deferred. |
| Deferred | Terraform, Cloud Run and Cloud SQL provisioning, EAS, observability, secrets management, generators, Claude skills, database access layer, migrations, pooling, roles, database testing strategy | Not needed to scaffold; several are human-owned. |

## Acceptance criteria

The scaffold is complete when all of the following hold:

1. `SignIn` is a pure component in `packages/ui` and renders in Storybook
   (web) with stories for idle, loading, and error states.
2. The Expo app renders the `SignIn` component at its `sign-in` route on web.
   It also renders in the iOS simulator and Android emulator via Expo Go if
   that is possible without an Expo or EAS account; if an account turns out
   to be required, web alone satisfies this criterion and the gap is noted.
3. The API exposes `POST /auth/session`. Its route test is written with Jest
   `test.failing`, so the suite is green while the test body genuinely
   fails, and the suite will turn red the day the route starts passing
   without the test being updated.
4. `docker compose up` starts a PostgreSQL container. Nothing in the
   repository connects to it.
5. `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass from the repo root
   across every workspace.
6. `lint-staged` runs ESLint and Prettier on staged files at commit time.
7. A GitHub Actions workflow runs lint, typecheck, and test when a pull
   request is opened or updated.

## Architecture

Turborepo with pnpm workspaces. Node 26 (Active LTS) pinned in `.nvmrc`
and root `engines`. pnpm uses `nodeLinker: hoisted` in `pnpm-workspace.yaml`,
the Expo-documented fallback, so Jest transform patterns and Metro
resolution see a flat `node_modules`. Package scope is `@bandwich`.

| Workspace | Package name | Role in scaffold |
| --- | --- | --- |
| `apps/mobile` | `@bandwich/mobile` | Expo app (latest stable SDK), Expo Router, NativeWind. Targets iOS, Android, and web. Web is a static export. One `sign-in` route. |
| `apps/api` | `@bandwich/api` | Hono on Node. Zod request and response validation. `GET /health` and `POST /auth/session`. |
| `packages/ui` | `@bandwich/ui` | React Native Reusables setup, `SignIn` component, Storybook (react-native-web). |
| `packages/api-client` | `@bandwich/api-client` | Zod schemas for the two routes, typed fetch wrapper, `ApiError`. Shared by app and API. |
| `packages/db` | `@bandwich/db` | Human-owned boundary. Contains a README stating ownership and nothing else. |
| `packages/config-typescript` | `@bandwich/config-typescript` | Base, React Native, and Node tsconfigs. |
| `packages/config-eslint` | `@bandwich/config-eslint` | ESLint flat config presets. |
| `packages/config-jest` | `@bandwich/config-jest` | Jest presets for Expo and Node packages. |

Repo root holds `turbo.json`, `pnpm-workspace.yaml`, `docker-compose.yml`,
Prettier config, Husky and lint-staged config, and `.github/workflows/`.

Turbo tasks: `dev`, `build`, `lint`, `typecheck`, `test`, `storybook`.

## Components

### `SignIn` (`packages/ui`)

Pure presentational component. Props:

- `onGoogle: () => void`
- `onApple: () => void`
- `loading?: boolean` disables both buttons and shows a spinner
- `error?: string` renders an error message below the buttons

No Firebase import, no navigation, no state. Built from React Native
Reusables primitives styled with NativeWind.

### `sign-in` route (`apps/mobile`)

`app/sign-in.tsx` is a one-line re-export of `src/screens/sign-in.tsx`. Route
files stay thin because Expo Router turns every file under `app/` into a
route, including a colocated `.test` file. The screen renders `SignIn`. Holds `loading` and `error` in local state. The button
handlers are stubs that log and do nothing. A `src/auth/` module exists with
the Firebase JS SDK initialised from public env vars but exports only
`getIdToken()` returning `null`; the real sign-in flow is out of scope.

### API (`apps/api`)

- `GET /health` returns `{ status: "ok" }`.
- `POST /auth/session` accepts `{ idToken: string }` and is specified to
  return `{ userId: string }` after verifying the token with the Firebase
  Admin SDK. In the scaffold the handler returns `501 Not Implemented`.
  The route test asserts the specified behaviour and is marked
  `test.failing`.
- Uniform error envelope `{ error: { code: string, message: string } }`
  for every non-2xx response, validated by a shared Zod schema.
- Firebase Admin is initialised lazily and only if credentials are present,
  so the server starts without them.

### API client (`packages/api-client`)

- Zod schemas: `HealthResponse`, `AuthSessionRequest`, `AuthSessionResponse`,
  `ErrorEnvelope`. These are the single source of truth for both sides.
- `createApiClient({ baseUrl, getToken })` returning `health()` and
  `postAuthSession(idToken)`.
- `ApiError` carrying status, code, and message, thrown on any non-2xx or
  schema-invalid response.

### Database boundary (`packages/db`)

A README stating the package is human-owned under the project CLAUDE.md,
listing the open decisions from the ADR (access layer details, migration
tool, pooling, role layout, type generation direction), and nothing else.

### Local Postgres (`docker-compose.yml`)

One `postgres` service with a named volume and a healthcheck. The image tag
is read from an environment variable so the PostgreSQL major version, an
open human decision in the ADR, is set in `.env` rather than in the file.
The default in `.env.example` is left blank with a comment pointing to the
ADR.

## Data flow

The only cross-package call in the scaffold is the specification of
`POST /auth/session`: client sends an ID token, API verifies it, returns the
caller's identity. Nothing persists. Nothing reads from Postgres.

## Error handling

API: Hono error handler maps thrown errors and Zod validation failures to
the error envelope. Client: `ApiError` for transport, status, and schema
failures. UI: `SignIn` displays whatever `error` string it is given.

## Testing (application level)

Jest everywhere, one preset package. Tests are colocated as `*.test.ts` or
`*.test.tsx` beside the file they cover; there are no `__tests__/`
directories. Build configs exclude `src/**/*.test.ts` so tests never reach
`dist/`. Node packages transpile with
`@swc/jest`, which is independent of the TypeScript version. Hono 5 is
ESM-only, so the API's Jest config transforms it instead of ignoring
`node_modules`.

- `packages/ui`: render test for `SignIn` covering the three states and
  that the callbacks fire.
- `apps/api`: `GET /health` returns the expected body; `POST /auth/session`
  specified behaviour under `test.failing`; malformed body returns the error
  envelope with a 400.
- `packages/api-client`: `health()` parses a valid response; an invalid
  response throws `ApiError`.
- `apps/mobile`: one render test that the `sign-in` screen mounts through the
  router (`src/screens/sign-in.test.tsx`).

No database tests exist in the scaffold. Database testing strategy is a
separate, human-owned project that follows the scaffold.

## Tooling

- ESLint flat config and Prettier shared from `packages/config-eslint` and
  the root Prettier config.
- Husky `pre-commit` hook runs lint-staged with ESLint `--fix` and Prettier
  on staged files.
- `.github/workflows/ci.yml` on `pull_request`: checkout, pnpm with cache,
  install, `turbo lint typecheck test`.
- Storybook for `packages/ui` using react-native-web, run from the
  `storybook` Turbo task.

## Firebase configuration needed

None of these block the scaffold. Each location ships with a placeholder in
a committed `.env.example` and is read from an untracked `.env`.

| Value | Where it goes | Needed for |
| --- | --- | --- |
| Web app config: `apiKey`, `authDomain`, `projectId`, `appId` | `apps/mobile/.env` as `EXPO_PUBLIC_FIREBASE_*` | Initialising the client SDK |
| Service account JSON path, or Application Default Credentials | `apps/api/.env` as `GOOGLE_APPLICATION_CREDENTIALS` | Token verification, later |
| Google OAuth client IDs for iOS and Android | `apps/mobile/.env`, later | Native Google sign-in, out of scope |
| Apple Sign in with Apple configuration | Expo config, later | Native Apple sign-in, out of scope |

The user creates the Firebase project and enables the Google and Apple
providers when ready.

## Out of scope

Terraform, Cloud Run, Cloud SQL provisioning, EAS, any database schema or
connection, any real sign-in flow, email/password auth, Turbo generators,
Claude skills, observability, secrets management.

## Ownership Split

### Protected (human-owned)

1. A database the application can connect to, with an access layer,
   migrations, roles, and pooling strategy - **missing by design**. The
   scaffold creates the `packages/db` boundary and a local Postgres
   container but does not connect to it. No scaffold work depends on this.
2. PostgreSQL major version for the local container - **open** in the ADR.
   The compose file reads it from `.env`; the human sets it.

### Implementable (AI-owned)

1. Monorepo root, Turbo, pnpm, Node pin, Prettier, Husky, lint-staged -
   depends on: none
2. `packages/config-*` - depends on: none
3. `packages/ui` with `SignIn` and Storybook - depends on: none
4. `packages/api-client` - depends on: none
5. `apps/api` with both routes and tests - depends on: none
6. `apps/mobile` with the `sign-in` route - depends on: none
7. `packages/db` README and `docker-compose.yml` - depends on: protected
   item 2 for the image tag, resolved by reading it from `.env`
8. GitHub Actions workflow - depends on: none

### Learning opportunities

Neither protected item blocks the scaffold, so no halt is raised. Two items
worth noting for when the database project begins:

- **Opportunity:** The local Postgres container will be the first place
  the application's database roles and connection limits are exercised.
- **Learning objective:** PostgreSQL operations and security: role layout
  for application versus migration access, and connection pooling under the
  Cloud SQL micro tier's limit.
- **Challenge:** Decide which PostgreSQL major version to run locally and in
  Cloud SQL, and what should be identical between the two environments for
  local experiments to be representative.
- **Evidence of success:** A written note in the ADR's open decisions
  closing the version question, and a local container that starts with the
  same major version Cloud SQL will run.
- **Start here:** `.claude/skills/postgres-review/references/project/`
  checklists and the PostgreSQL manual's "Server Setup and Operation"
  chapter.
