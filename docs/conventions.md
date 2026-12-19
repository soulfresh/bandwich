# Project Conventions

Decisions about how this repository is laid out and worked in. These are not
derivable from the code and apply to humans and agents alike. The learning
boundaries in `CLAUDE.md` take precedence over anything here.

## Repository

- pnpm 12 workspaces under Turborepo, `nodeLinker: hoisted`. Run `pnpm` from
  the repo root; corepack selects the version from `packageManager`. Use
  `corepack enable` if the global `pnpm` is a 9.x shim.
- Node 26 (`.nvmrc`). TypeScript is pinned to 6.x via the pnpm catalog. Do not
  install TypeScript 7 until typescript-eslint supports it.
- Shared dependency versions live in the `catalog:` block of
  `pnpm-workspace.yaml`. Add new cross-package dependencies there.
- Turbo runs `build`, `lint`, `typecheck`, `test`, and `build-storybook`. Dev
  servers run directly: `pnpm dev:mobile`, `pnpm dev:api`, `pnpm dev:storybook`.
- `./bw` at the repo root is the project CLI for common tasks (`./bw --help`).
  Node 26 runs its TypeScript source in `packages/cli` directly, so there is no
  build step; add a command there rather than a new root `package.json` script.
- `docs/TODO.md` is the working checklist for the current milestone. Specs go
  in `docs/specs/`, plans in `docs/plans/`, decisions in `docs/decisions/`.

## pnpm 12 behaviours to expect

- Dependency build scripts are blocked until approved. If `pnpm install` fails
  with `ERR_PNPM_IGNORED_BUILDS`, add the package to `allowBuilds` in
  `pnpm-workspace.yaml`: `true` only if the build is needed, `false` otherwise.
- Packages published less than a day ago are refused, and pnpm may insert a
  `minimumReleaseAgeExclude` entry on its own. Never keep that entry. Pin the
  newest version that is old enough instead.
- Two peer warnings from `apps/mobile` are known and harmless: Expo's ESLint
  plugins do not yet declare ESLint 10, and `@react-native/metro-config` is one
  patch ahead of what the CLI plugin wants.

## Packages

| Package | Role |
| --- | --- |
| `apps/mobile` | Expo SDK 58 app for iOS, Android, and static web |
| `apps/api` | Hono 5 API on Node, deployed to Cloud Run |
| `packages/ui` | Shared React Native components (React Native Reusables + NativeWind) and Storybook |
| `packages/api-client` | Zod schemas and typed fetch client; the single API contract |
| `packages/cli` | The `./bw` project CLI (Commander); `./bw --help` lists the tasks |
| `packages/db` | Database layer. Human-owned; see `CLAUDE.md` and its README |
| `packages/config-*` | Shared TypeScript, ESLint, and Jest configuration |

## Tests

- Jest everywhere. Node packages use `@bandwich/config-jest/node` (SWC);
  React Native packages use the `jest-expo` preset.
- Tests are colocated as `*.test.ts` or `*.test.tsx` beside the file they
  cover. There are no `__tests__/` directories. Build configs exclude
  `src/**/*.test.ts`.
- Node packages import with `.js` extensions (`./app.js`) because they use
  `nodenext` resolution; the Jest preset strips the extension.
- `@testing-library/react-native` 14 and `expo-router/testing-library` are
  async: `await render(...)`, `await renderRouter(...)`, `await fireEvent.press(...)`.
- A `test.failing` marks specified behaviour that is not implemented yet. The
  suite stays green while the body fails and turns red when it starts passing.
  Remove `.failing` when you implement the behaviour.
- Database tests are human-owned and follow a separate strategy. See
  `CLAUDE.md`.

## Mobile (`apps/mobile`)

- Expo Router. Every file under `app/` is a route, so route files are thin:
  `export { default } from '@/screens/<name>';`. Screens, their tests, and
  everything else live under `src/`. Never put a `.test` file in `app/`.
- `@/*` maps to `src/*` for the app only. Shared packages must not use it.
- `tsconfig.json` lists `expo/types` in `types` so CSS imports and Expo globals
  typecheck in CI, where the git-ignored `expo-env.d.ts` is never generated.
- Styling is NativeWind 4 with Tailwind 3 classes. Theme tokens come from
  `global.css`; the Tailwind content globs include `packages/ui/src`.
- Install Expo-managed packages with `npx expo install <pkg>` so versions match
  the SDK, then run `pnpm install` from the root. Use `pnpm add` only for
  non-Expo dev dependencies.
- Web output is `static` (`app.json`). There is no Expo server and no API
  routes in the app.
- Public config comes from `EXPO_PUBLIC_*` variables in `apps/mobile/.env`;
  the keys are listed in `.env.example`. Values are inlined into the bundle,
  so nothing secret goes there.
- Firebase Auth uses the Firebase JS SDK, initialised lazily in `src/auth/`.
  Screens do not import Firebase directly.
- Simulators work from `npx expo start` without an Expo account. EAS Build,
  EAS Update, and development builds are deferred until native sign-in needs
  them.

## Shared UI (`packages/ui`)

- Components are React Native Reusables primitives under `src/components/ui/`,
  composed into project components under `src/components/`.
- Add primitives with `pnpm dlx @react-native-reusables/cli@latest add <name>`
  from `packages/ui`, then rewrite the generated `@/` imports to relative paths.
  Metro in `apps/mobile` does not read this package's tsconfig paths.
- The package ships TypeScript source (`main`, `types`, and `react-native` all
  point at `src/index.ts`); the consuming app's Babel config transforms it.
- Every shared component gets a colocated test and a Storybook story.
  Storybook is `@storybook/react-native-web-vite`; `global.css` is imported in
  `.storybook/preview.tsx`.

## API (`apps/api`) and client (`packages/api-client`)

- Request and response shapes are Zod schemas in `packages/api-client`, defined
  there first and imported by both the API and the client. The API never
  declares a wire shape of its own.
- One file per route under `src/routes/`, exporting a `register<Name>(app)`
  function that calls `app.openapi(createRoute(...), handler)`. `createApp()`
  in `src/app.ts` wires routes, CORS, the error handler, and `/openapi.json`.
  `src/index.ts` only listens.
- All non-2xx responses use the error envelope
  `{ error: { code, message } }`. Throw `ApiHttpError(status, code, message)`
  from handlers; validation failures become `bad_request` via `defaultHook`.
- The client throws `ApiError(status, code, message)` for non-2xx responses,
  schema-invalid responses, and envelope errors.
- Hono 5 is ESM-only. The Jest preset transforms `hono` and `@hono/*`.
- `pnpm dev:api` builds the client once, then runs the client's `tsc --watch`
  and the API's `tsx watch` together. Editing either package restarts the
  server. Ctrl-C stops both.
- Handlers call an agreed data-access interface and nothing else. If the
  interface does not exist, stop and ask; see `.claude/skills/db-boundary`.

## Environment and secrets

- Every environment variable has a committed `.env.example` entry with an
  empty value or a safe local default. Real `.env` files are git-ignored.
- `apps/api/.env`: `PORT`, `CORS_ORIGINS`, `GOOGLE_APPLICATION_CREDENTIALS`,
  `FIREBASE_PROJECT_ID`. The server starts without Firebase credentials.
- Root `.env`: optional overrides for the local container's superuser,
  password, database name, host port, and the `migrator` and `application`
  role passwords. Every value has a default, so the file is not required.
  The PostgreSQL major version is pinned in `docker-compose.yml`
  (`postgres:18`, floating minor) to match Cloud SQL; it is a project
  decision, not an environment one.
- Database roles are created by `packages/db/docker-entrypoint-initdb.d/` on
  the container's first start. Changing that SQL needs `./bw db reset`
  (`docker compose down -v`, up, migrate) to take effect. See
  `docs/decisions/0002-database-roles.md`.
- Migrations are dbmate files in `packages/db/migrations`, applied with
  `./bw db migrate` (or by `./bw dev api` before the server starts), never
  on container start. `./bw gen db migration <name>` creates one.
  `packages/db/schema.sql` is written by that `migrate` and committed with
  the migration; `./bw test db` and CI fail if a fresh database differs
  from it. dbmate connects as `migrator` switched to `owner` through the
  Compose `DATABASE_URL`; there is no copy in `.env`.

## Formatting, linting, hooks, CI

- Prettier formats everything except `.claude/`, `docs/`, `CLAUDE.md`, and
  `TODO.md`, which are prose and vendored files.
- ESLint 10 flat config. Each package has its own `eslint.config.mjs` that
  extends `@bandwich/config-eslint/base` or `/react`; ESLint resolves config
  from the linted file's directory.
- Squawk lints `packages/db/migrations/*.sql` for unsafe DDL. It is the
  `lint` script of `@bandwich/db`, so `pnpm lint` and CI run it with the
  other linters; `.squawk.toml` at the root holds the rule set.
- Husky runs lint-staged on commit: ESLint `--fix` per workspace, Squawk on
  staged migrations, then Prettier. CI (`.github/workflows/ci.yml`) runs install, lint, typecheck,
  test, and the Prettier check on pull requests, plus a separate `db-tests`
  job that bootstraps a throwaway PostgreSQL container, applies the
  migrations, checks `schema.sql` for drift, and runs the pgTAP suite.
- Commit messages use conventional prefixes (`feat`, `fix`, `chore`,
  `refactor`, `docs`, `test`).
