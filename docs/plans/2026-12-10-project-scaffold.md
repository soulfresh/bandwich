# Project Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development
> (recommended) or executing-plans to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create the Bandwich Turborepo monorepo with an Expo app, a Hono API, shared UI, API-client, and config packages, wired so that lint, typecheck, tests, Storybook, pre-commit hooks, and CI all run green.

**Architecture:** pnpm workspaces under Turborepo with `nodeLinker: hoisted`. One Expo Router app targets iOS, Android, and static web. A standalone Hono API on Node exposes `GET /health` and `POST /auth/session` (501 in scaffold). Zod schemas in `@bandwich/api-client` are the single contract shared by app and API. `@bandwich/ui` holds React Native Reusables components styled with NativeWind and a Storybook (react-native-web-vite). `@bandwich/db` is an empty human-owned boundary; Docker Compose starts Postgres that nothing connects to.

**Tech Stack:** Node 26, pnpm 12, Turborepo 2.11, TypeScript 6.x, Expo SDK 58 (React 19.3, RN 0.88), Expo Router, NativeWind 4.2 + Tailwind 3.4, React Native Reusables, Storybook 11 (`@storybook/react-native-web-vite`), Hono 5 + `@hono/node-server` 2 + `@hono/zod-openapi` 1.6, Zod 4, Jest 30 (`jest-expo` for RN packages, `@swc/jest` for Node packages), ESLint 10 flat config + typescript-eslint 8, Prettier 3, Husky 9 + lint-staged 17, GitHub Actions, Docker Compose, firebase 13 (client), firebase-admin 14.

**Spec:** `docs/specs/2026-12-10-project-scaffold-design.md`

> **Amended 2026-12-11:** tests are colocated as `*.test.ts(x)` beside their source instead of in `__tests__/` directories, and Expo Router route files are thin re-exports of screens in `apps/mobile/src/screens/` (a `.test` file inside `app/` would become a route). The branch reflects this layout; the task text below was updated to match.

## Database Inventory

Verified on 2026-12-10 against the repository. The repository contains no migrations, schema files, SQL, data-access code, or database tests (`git ls-files` shows only `.claude/`, `docs/`, `CLAUDE.md`, `TODO.md`). This plan reads or writes no persistent data and depends on no database capability.

| Capability (behavioral) | Where it exists | Interface tasks will call |
|---|---|---|
| none | n/a | n/a |

The spec's two protected items are handled as follows: the PostgreSQL major version is read from a root `.env` variable that the human sets (Task 7); the database layer itself is not touched. No task below creates a table, SQL, migration, role, policy, fixture, or seed.

## Global Constraints

- Node `>=26` (`.nvmrc` = `26`), pnpm `12.x` declared in root `packageManager`.
- TypeScript pinned to `^6.0.2` everywhere via the pnpm catalog. Do not install TypeScript 7.
- Package scope `@bandwich`. Workspaces: `apps/*`, `packages/*`.
- Jest 30 is the only test runner. RN packages use preset `jest-expo`; Node packages use `@swc/jest` via `@bandwich/config-jest/node`.
- NativeWind 4.x + Tailwind CSS 3.x. Do not install NativeWind 5 or Tailwind 4.
- Expo app `web.output` is `"static"`. No Expo server, no API routes in the Expo app.
- `POST /auth/session` returns 501 in the scaffold; its test is `test.failing`.
- Nothing connects to PostgreSQL. `packages/db` contains only a README.
- All `.env` files are git-ignored; every env var has a committed `.env.example` entry.
- Firebase credentials are optional: the API must start and the app must render with placeholders.
- Commit on the working branch after each task; never push.

**Database boundary (non-negotiable).** Schema, constraints, migrations,
indexes, RLS policies, roles and grants, database functions, raw SQL,
storage access rules, transaction strategy, and database tests are
human-owned in this project. If a task cannot be completed without creating
or changing any of these, STOP. Do not work around it through an ORM model,
helper, fixture, seed, or generated migration. Report status BLOCKED with a
description of the capability the application needs, stated as behavior,
not as a design. Read `.claude/skills/db-boundary/SKILL.md` if any term here
is unclear.

---

## File Structure

```
.
├── .github/workflows/ci.yml           Task 8   lint, typecheck, test on PR
├── .husky/pre-commit                  Task 8   runs lint-staged
├── .nvmrc  .gitignore  .prettierrc  .prettierignore   Task 1
├── .env.example  docker-compose.yml   Task 7   Postgres container, version from .env
├── package.json  pnpm-workspace.yaml  turbo.json   Task 1
├── apps/
│   ├── api/                           Task 3   Hono server
│   │   ├── src/app.ts                 builds the OpenAPIHono app (no listen)
│   │   ├── src/index.ts               serve() entry
│   │   ├── src/errors.ts              error envelope helpers + onError
│   │   ├── src/routes/health.ts
│   │   ├── src/routes/auth-session.ts
│   │   ├── src/firebase.ts            lazy firebase-admin init
│   │   ├── src/health.test.ts  src/auth-session.test.ts   colocated tests
│   │   ├── jest.config.cjs  tsconfig.json  eslint.config.js  package.json  .env.example
│   └── mobile/                        Tasks 4, 6   Expo app
│       ├── app/_layout.tsx  app/index.tsx  app/sign-in.tsx   (sign-in re-exports the screen)
│       ├── src/screens/sign-in.tsx  src/screens/sign-in.test.tsx
│       ├── src/auth/firebase.ts  src/auth/index.ts
│       ├── global.css  tailwind.config.js  babel.config.js  metro.config.js
│       ├── app.json  jest.config.js  tsconfig.json  eslint.config.js  package.json  .env.example
└── packages/
    ├── api-client/                    Task 2   Zod schemas + fetch client
    │   ├── src/schemas.ts  src/client.ts  src/errors.ts  src/index.ts
    │   ├── src/schemas.test.ts  src/client.test.ts
    │   ├── jest.config.cjs  tsconfig.json  eslint.config.js  package.json
    ├── config-eslint/                 Task 2   base.js, react.js
    ├── config-jest/                   Task 2   node.cjs
    ├── config-typescript/             Task 2   base.json, node.json, react-native.json
    ├── db/README.md                   Task 7   human-owned boundary
    └── ui/                            Task 5   RNR components, SignIn, Storybook
        ├── src/components/ui/button.tsx  text.tsx   (from RNR registry)
        ├── src/components/sign-in.tsx
        ├── src/lib/utils.ts
        ├── src/index.ts
        ├── src/components/sign-in.test.tsx
        ├── src/components/sign-in.stories.tsx
        ├── .storybook/main.ts  .storybook/preview.tsx
        ├── global.css  tailwind.config.js  postcss.config.cjs  babel.config.js  components.json
        ├── jest.config.js  tsconfig.json  eslint.config.js  package.json
```

---

### Task 1: Monorepo root

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.nvmrc`, `.gitignore`, `.prettierrc`, `.prettierignore`, `README.md`
- Create: `apps/.gitkeep`, `packages/.gitkeep` (removed by later tasks)

**Interfaces:**
- Consumes: none
- Produces: root scripts `pnpm lint|typecheck|test|build|dev|storybook` delegating to Turbo; pnpm catalog entries `typescript`, `prettier`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `jest`, `@types/jest`, `@swc/core`, `@swc/jest`, `zod`.

- [ ] **Step 1: Create a feature branch and install pnpm 12**

```bash
cd /Users/marcwren/Development/atom-dance/bandwich
git checkout -b scaffold
npm install -g pnpm@12
pnpm --version   # expect 12.x
node --version   # expect v26.x
```

- [ ] **Step 2: Write `.nvmrc`, `.gitignore`, Prettier config**

`.nvmrc`:
```
26
```

`.gitignore`:
```
node_modules/
dist/
build/
coverage/
.turbo/
.expo/
expo-env.d.ts
web-build/
storybook-static/
*.log
.DS_Store
.env
.env.*
!.env.example
.sdd/
```

`.prettierrc`:
```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100
}
```

`.prettierignore`:
```
node_modules
dist
build
coverage
.turbo
.expo
storybook-static
pnpm-lock.yaml
```

- [ ] **Step 3: Write `pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"

nodeLinker: hoisted

catalog:
  typescript: ^6.0.2
  prettier: ^3.10.2
  eslint: ^10.16.0
  "@eslint/js": ^10.0.1
  typescript-eslint: ^8.75.0
  eslint-config-prettier: ^10.1.8
  jest: ^30.5.2
  "@types/jest": ^30.0.0
  "@swc/core": ^1.13.0
  "@swc/jest": ^0.2.39
  zod: ^4.6.7
```

If `pnpm install` later reports that a catalog version does not exist, replace it with the output of `npm view <pkg> version` and continue.

- [ ] **Step 4: Write root `package.json`**

```json
{
  "name": "bandwich",
  "private": true,
  "packageManager": "pnpm@12.29.0",
  "engines": { "node": ">=26" },
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "storybook": "turbo run storybook",
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  },
  "devDependencies": {
    "prettier": "catalog:",
    "turbo": "^2.11.14"
  }
}
```

Replace `12.29.0` with the exact output of `pnpm --version`.

- [ ] **Step 5: Write `turbo.json`**

```json
{
  "$schema": "https://turborepo.dev/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "lint": { "dependsOn": ["^build"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build"] },
    "dev": { "dependsOn": ["^build"], "cache": false, "persistent": true },
    "storybook": { "dependsOn": ["^build"], "cache": false, "persistent": true },
    "build-storybook": { "dependsOn": ["^build"], "outputs": ["storybook-static/**"] }
  }
}
```

- [ ] **Step 6: Write `README.md`**

```markdown
# Bandwich

Band management app. Monorepo managed with pnpm and Turborepo.

- `apps/mobile` – Expo app (iOS, Android, static web)
- `apps/api` – Hono API on Node
- `packages/ui` – shared React Native components and Storybook
- `packages/api-client` – Zod schemas and typed API client
- `packages/db` – database layer (human-owned, see CLAUDE.md)
- `packages/config-*` – shared TypeScript, ESLint, and Jest configuration

## Setup

    nvm use
    npm install -g pnpm@12
    pnpm install
    cp .env.example .env            # set POSTGRES_IMAGE_TAG
    cp apps/api/.env.example apps/api/.env
    cp apps/mobile/.env.example apps/mobile/.env

## Commands

    pnpm dev          # all dev servers
    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm storybook
    docker compose up -d
```

- [ ] **Step 7: Install and verify**

```bash
mkdir -p apps packages && touch apps/.gitkeep packages/.gitkeep
pnpm install
pnpm turbo run lint typecheck test
```
Expected: install succeeds; Turbo reports "No tasks were executed" or 0 tasks, exit 0.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold monorepo root with pnpm, turbo, prettier"
```

---

### Task 2: Shared config packages and `@bandwich/api-client`

**Files:**
- Create: `packages/config-typescript/package.json`, `base.json`, `node.json`, `react-native.json`
- Create: `packages/config-eslint/package.json`, `base.js`, `react.js`
- Create: `packages/config-jest/package.json`, `node.cjs`
- Create: `packages/api-client/package.json`, `tsconfig.json`, `eslint.config.js`, `jest.config.cjs`, `src/schemas.ts`, `src/errors.ts`, `src/client.ts`, `src/index.ts`, `src/schemas.test.ts`, `src/client.test.ts`
- Delete: `packages/.gitkeep`

**Interfaces:**
- Consumes: catalog entries from Task 1
- Produces:
  - `@bandwich/config-typescript/base.json|node.json|react-native.json`
  - `@bandwich/config-eslint/base` (default export: flat config array), `@bandwich/config-eslint/react`
  - `@bandwich/config-jest/node` (CommonJS export: Jest config object)
  - `@bandwich/api-client` exports:
    - `HealthResponseSchema`, `AuthSessionRequestSchema`, `AuthSessionResponseSchema`, `ErrorEnvelopeSchema` and types `HealthResponse`, `AuthSessionRequest`, `AuthSessionResponse`, `ErrorEnvelope`
    - `class ApiError extends Error { status: number; code: string }`
    - `createApiClient(options: { baseUrl: string; getToken?: () => Promise<string | null>; fetch?: typeof fetch }): { health(): Promise<HealthResponse>; postAuthSession(idToken: string): Promise<AuthSessionResponse> }`

- [ ] **Step 1: `packages/config-typescript`**

`packages/config-typescript/package.json`:
```json
{
  "name": "@bandwich/config-typescript",
  "version": "0.0.0",
  "private": true,
  "files": ["*.json"]
}
```

`packages/config-typescript/base.json`:
```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "strict": true,
    "target": "es2024",
    "lib": ["es2024"],
    "skipLibCheck": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "forceConsistentCasingInFileNames": true,
    "noUncheckedIndexedAccess": true,
    "resolveJsonModule": true,
    "types": []
  }
}
```

`packages/config-typescript/node.json`:
```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "extends": "./base.json",
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

`packages/config-typescript/react-native.json`:
```json
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "extends": "./base.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "jsxImportSource": "nativewind",
    "lib": ["es2024", "dom"],
    "noEmit": true,
    "allowJs": true
  }
}
```

- [ ] **Step 2: `packages/config-eslint`**

`packages/config-eslint/package.json`:
```json
{
  "name": "@bandwich/config-eslint",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./base": "./base.js",
    "./react": "./react.js"
  },
  "dependencies": {
    "@eslint/js": "catalog:",
    "eslint-config-prettier": "catalog:",
    "eslint-plugin-react-hooks": "^7.1.1",
    "typescript-eslint": "catalog:"
  },
  "peerDependencies": {
    "eslint": "catalog:"
  }
}
```

`packages/config-eslint/base.js`:
```js
// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    ignores: ['dist/**', 'build/**', 'coverage/**', '.expo/**', 'storybook-static/**', 'node_modules/**'],
  },
  {
    files: ['**/*.{js,cjs,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  prettier,
);
```

`packages/config-eslint/react.js`:
```js
// @ts-check
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import base from './base.js';

export default defineConfig(base, {
  files: ['**/*.{jsx,tsx}'],
  plugins: { 'react-hooks': reactHooks },
  rules: reactHooks.configs.recommended.rules,
});
```

If `reactHooks.configs.recommended.rules` is undefined under v7, use `reactHooks.configs['recommended-latest'].rules` (check `node_modules/eslint-plugin-react-hooks/index.js` after install).

- [ ] **Step 3: `packages/config-jest`**

`packages/config-jest/package.json`:
```json
{
  "name": "@bandwich/config-jest",
  "version": "0.0.0",
  "private": true,
  "exports": {
    "./node": "./node.cjs"
  },
  "dependencies": {
    "@swc/core": "catalog:",
    "@swc/jest": "catalog:"
  },
  "peerDependencies": {
    "jest": "catalog:"
  }
}
```

`packages/config-jest/node.cjs`:
```js
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  moduleFileExtensions: ['ts', 'js', 'cjs', 'mjs', 'json'],
  transform: {
    '^.+\\.(t|j)sx?$': [
      '@swc/jest',
      {
        jsc: { parser: { syntax: 'typescript', tsx: false }, target: 'es2022' },
        module: { type: 'commonjs' },
      },
    ],
  },
  // Hono 5 ships ESM only. Transform it (and any other ESM-only dep) instead of ignoring node_modules.
  transformIgnorePatterns: ['/node_modules/(?!(hono|@hono)/)'],
  // Strip `.js` extensions that nodenext TS source uses in relative imports.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  clearMocks: true,
};
```

- [ ] **Step 4: `packages/api-client` package files**

`packages/api-client/package.json`:
```json
{
  "name": "@bandwich/api-client",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint .",
    "test": "jest"
  },
  "dependencies": {
    "zod": "catalog:"
  },
  "devDependencies": {
    "@bandwich/config-eslint": "workspace:*",
    "@bandwich/config-jest": "workspace:*",
    "@bandwich/config-typescript": "workspace:*",
    "@types/jest": "catalog:",
    "@types/node": "^26.1.1",
    "eslint": "catalog:",
    "jest": "catalog:",
    "typescript": "catalog:"
  }
}
```

`packages/api-client/tsconfig.json`:
```json
{
  "extends": "@bandwich/config-typescript/node.json",
  "compilerOptions": { "rootDir": "src", "outDir": "dist", "types": ["node", "jest"] },
  "include": ["src"]
}
```

`packages/api-client/tsconfig.build.json`:
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "types": ["node"] },
  "exclude": ["src/**/*.test.ts"]
}
```

`packages/api-client/eslint.config.js`:
```js
import base from '@bandwich/config-eslint/base';
export default base;
```

`packages/api-client/jest.config.cjs`:
```js
module.exports = require('@bandwich/config-jest/node');
```

- [ ] **Step 5: Write failing schema tests**

`packages/api-client/src/schemas.test.ts`:
```ts
import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
  HealthResponseSchema,
} from './schemas.js';

describe('schemas', () => {
  test('HealthResponse accepts { status: "ok" } only', () => {
    expect(HealthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' });
    expect(HealthResponseSchema.safeParse({ status: 'down' }).success).toBe(false);
  });

  test('AuthSessionRequest requires a non-empty idToken', () => {
    expect(AuthSessionRequestSchema.parse({ idToken: 'abc' })).toEqual({ idToken: 'abc' });
    expect(AuthSessionRequestSchema.safeParse({ idToken: '' }).success).toBe(false);
    expect(AuthSessionRequestSchema.safeParse({}).success).toBe(false);
  });

  test('AuthSessionResponse requires userId', () => {
    expect(AuthSessionResponseSchema.parse({ userId: 'u1' })).toEqual({ userId: 'u1' });
    expect(AuthSessionResponseSchema.safeParse({}).success).toBe(false);
  });

  test('ErrorEnvelope has error.code and error.message', () => {
    const ok = ErrorEnvelopeSchema.parse({ error: { code: 'not_found', message: 'nope' } });
    expect(ok.error.code).toBe('not_found');
    expect(ErrorEnvelopeSchema.safeParse({ error: { code: 'x' } }).success).toBe(false);
  });
});
```

- [ ] **Step 6: Install and run the test to verify it fails**

```bash
rm -f packages/.gitkeep
pnpm install
pnpm --filter @bandwich/api-client test
```
Expected: FAIL, "Cannot find module './schemas.js'".

- [ ] **Step 7: Implement schemas**

`packages/api-client/src/schemas.ts`:
```ts
import { z } from 'zod';

export const HealthResponseSchema = z.object({ status: z.literal('ok') });
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AuthSessionRequestSchema = z.object({ idToken: z.string().min(1) });
export type AuthSessionRequest = z.infer<typeof AuthSessionRequestSchema>;

export const AuthSessionResponseSchema = z.object({ userId: z.string().min(1) });
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const ErrorEnvelopeSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
```

- [ ] **Step 8: Run schema tests**

```bash
pnpm --filter @bandwich/api-client test
```
Expected: PASS, 4 tests.

- [ ] **Step 9: Write failing client tests**

`packages/api-client/src/client.test.ts`:
```ts
import { ApiError } from './errors.js';
import { createApiClient } from './client.js';

function fakeFetch(status: number, body: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
}

describe('createApiClient', () => {
  test('health() parses a valid response', async () => {
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(200, { status: 'ok' }) });
    await expect(client.health()).resolves.toEqual({ status: 'ok' });
  });

  test('health() throws ApiError on schema-invalid 200', async () => {
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(200, { status: 'weird' }) });
    await expect(client.health()).rejects.toMatchObject({ name: 'ApiError', code: 'invalid_response', status: 200 });
  });

  test('non-2xx with error envelope becomes ApiError with server code', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fakeFetch(501, { error: { code: 'not_implemented', message: 'later' } }),
    });
    await expect(client.postAuthSession('tok')).rejects.toMatchObject({
      status: 501,
      code: 'not_implemented',
      message: 'later',
    });
  });

  test('non-2xx without envelope becomes ApiError with http_error code', async () => {
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: fakeFetch(502, 'bad gateway') });
    await expect(client.health()).rejects.toMatchObject({ status: 502, code: 'http_error' });
  });

  test('sends bearer token from getToken and JSON body', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const spy: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(JSON.stringify({ userId: 'u1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const client = createApiClient({ baseUrl: 'http://api.test/', fetch: spy, getToken: async () => 'T' });
    await expect(client.postAuthSession('idtok')).resolves.toEqual({ userId: 'u1' });
    expect(calls[0]?.url).toBe('http://api.test/auth/session');
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get('authorization')).toBe('Bearer T');
    expect(headers.get('content-type')).toBe('application/json');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.body).toBe(JSON.stringify({ idToken: 'idtok' }));
  });

  test('ApiError is an Error', () => {
    const e = new ApiError(400, 'bad_request', 'nope');
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('ApiError');
  });
});
```

- [ ] **Step 10: Run to verify failure**

```bash
pnpm --filter @bandwich/api-client test -- client
```
Expected: FAIL, cannot find `./errors.js` / `./client.js`.

- [ ] **Step 11: Implement errors and client**

`packages/api-client/src/errors.ts`:
```ts
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}
```

`packages/api-client/src/client.ts`:
```ts
import type { z } from 'zod';
import { ApiError } from './errors.js';
import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
  HealthResponseSchema,
  type AuthSessionResponse,
  type HealthResponse,
} from './schemas.js';

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  fetch?: typeof fetch;
}

export interface ApiClient {
  health(): Promise<HealthResponse>;
  postAuthSession(idToken: string): Promise<AuthSessionResponse>;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const base = options.baseUrl.replace(/\/+$/, '');

  async function request<T>(path: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('accept', 'application/json');
    if (init.body !== undefined) headers.set('content-type', 'application/json');
    const token = options.getToken ? await options.getToken() : null;
    if (token) headers.set('authorization', `Bearer ${token}`);

    const res = await fetchImpl(`${base}${path}`, { ...init, headers });
    const text = await res.text();
    let json: unknown = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }

    if (!res.ok) {
      const envelope = ErrorEnvelopeSchema.safeParse(json);
      if (envelope.success) {
        throw new ApiError(res.status, envelope.data.error.code, envelope.data.error.message);
      }
      throw new ApiError(res.status, 'http_error', `Request failed with status ${res.status}`);
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new ApiError(res.status, 'invalid_response', 'Response did not match the expected schema');
    }
    return parsed.data;
  }

  return {
    health: () => request('/health', { method: 'GET' }, HealthResponseSchema),
    postAuthSession: (idToken) =>
      request(
        '/auth/session',
        { method: 'POST', body: JSON.stringify(AuthSessionRequestSchema.parse({ idToken })) },
        AuthSessionResponseSchema,
      ),
  };
}
```

`packages/api-client/src/index.ts`:
```ts
export * from './schemas.js';
export * from './errors.js';
export * from './client.js';
```

- [ ] **Step 12: Run all api-client checks**

```bash
pnpm --filter @bandwich/api-client test
pnpm --filter @bandwich/api-client typecheck
pnpm --filter @bandwich/api-client lint
pnpm --filter @bandwich/api-client build && ls packages/api-client/dist/index.js
```
Expected: 10 tests pass; typecheck and lint exit 0; `dist/index.js` exists.

- [ ] **Step 13: Commit**

```bash
git add -A
git commit -m "feat: add shared config packages and @bandwich/api-client"
```

---

### Task 3: `@bandwich/api` Hono server

**Files:**
- Create: `apps/api/package.json`, `tsconfig.json`, `tsconfig.build.json`, `eslint.config.js`, `jest.config.cjs`, `.env.example`, `src/app.ts`, `src/index.ts`, `src/errors.ts`, `src/firebase.ts`, `src/routes/health.ts`, `src/routes/auth-session.ts`, `src/health.test.ts`, `src/auth-session.test.ts`
- Delete: `apps/.gitkeep`

**Interfaces:**
- Consumes: `@bandwich/api-client` schemas (Task 2); `@bandwich/config-*` (Task 2)
- Produces: `createApp(): OpenAPIHono` in `src/app.ts`; HTTP `GET /health`, `POST /auth/session`, `GET /openapi.json`; `verifyIdToken(idToken: string): Promise<{ uid: string }>` in `src/firebase.ts` (lazy admin init)

- [ ] **Step 1: Package files**

`apps/api/package.json`:
```json
{
  "name": "@bandwich/api",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch --env-file-if-exists=.env src/index.ts",
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/index.js",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "lint": "eslint .",
    "test": "jest"
  },
  "dependencies": {
    "@bandwich/api-client": "workspace:*",
    "@hono/node-server": "^2.1.11",
    "@hono/zod-openapi": "^1.6.4",
    "firebase-admin": "^14.6.0",
    "hono": "^5.0.1",
    "zod": "catalog:"
  },
  "devDependencies": {
    "@bandwich/config-eslint": "workspace:*",
    "@bandwich/config-jest": "workspace:*",
    "@bandwich/config-typescript": "workspace:*",
    "@types/jest": "catalog:",
    "@types/node": "^26.1.1",
    "eslint": "catalog:",
    "jest": "catalog:",
    "tsx": "^4.23.0",
    "typescript": "catalog:"
  }
}
```

`apps/api/tsconfig.json`:
```json
{
  "extends": "@bandwich/config-typescript/node.json",
  "compilerOptions": { "rootDir": "src", "outDir": "dist", "types": ["node", "jest"] },
  "include": ["src"]
}
```

`apps/api/tsconfig.build.json`:
```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "types": ["node"] },
  "exclude": ["src/**/*.test.ts"]
}
```

`apps/api/eslint.config.js`:
```js
import base from '@bandwich/config-eslint/base';
export default base;
```

`apps/api/jest.config.cjs`:
```js
module.exports = require('@bandwich/config-jest/node');
```

`apps/api/.env.example`:
```
PORT=8080
# Comma-separated origins allowed by CORS (static web app in dev).
CORS_ORIGINS=http://localhost:8081
# Path to a Firebase service-account JSON. Optional: the server starts without it,
# and POST /auth/session cannot verify tokens until it is set.
# On Cloud Run leave unset and rely on Application Default Credentials.
GOOGLE_APPLICATION_CREDENTIALS=
# Firebase project ID (needed when not derivable from the credentials file).
FIREBASE_PROJECT_ID=
```

- [ ] **Step 2: Failing health tests**

`apps/api/src/health.test.ts`:
```ts
import { createApp } from './app.js';

describe('GET /health', () => {
  test('returns { status: "ok" }', async () => {
    const res = await createApp().request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('unknown route returns the error envelope with 404', async () => {
    const res = await createApp().request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: 'Not Found' } });
  });

  test('GET /openapi.json serves the document', async () => {
    const res = await createApp().request('/openapi.json');
    expect(res.status).toBe(200);
    const doc = (await res.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/auth/session']));
  });
});
```

- [ ] **Step 3: Install and verify failure**

```bash
rm -f apps/.gitkeep
pnpm install
pnpm --filter @bandwich/api-client build
pnpm --filter @bandwich/api test
```
Expected: FAIL, cannot find `./app.js`.

- [ ] **Step 4: Implement errors, firebase, routes, app**

`apps/api/src/errors.ts`:
```ts
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ErrorEnvelope } from '@bandwich/api-client';

export class ApiHttpError extends HTTPException {
  readonly code: string;
  constructor(status: 400 | 401 | 403 | 404 | 409 | 415 | 422 | 500 | 501, code: string, message: string) {
    super(status, { message });
    this.code = code;
  }
}

export function envelope(code: string, message: string): ErrorEnvelope {
  return { error: { code, message } };
}

export function onError(err: Error, c: Context): Response {
  if (err instanceof ApiHttpError) {
    return c.json(envelope(err.code, err.message), err.status);
  }
  if (err instanceof HTTPException) {
    return c.json(envelope('http_error', err.message), err.status);
  }
  console.error(err);
  return c.json(envelope('internal_error', 'Internal Server Error'), 500);
}
```

`apps/api/src/firebase.ts`:
```ts
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

let app: App | undefined;

function getAdminApp(): App {
  if (app) return app;
  const existing = getApps()[0];
  if (existing) {
    app = existing;
    return app;
  }
  const projectId = process.env['FIREBASE_PROJECT_ID'];
  app = initializeApp(projectId ? { projectId } : undefined);
  return app;
}

export async function verifyIdToken(idToken: string): Promise<{ uid: string }> {
  const decoded = await getAuth(getAdminApp()).verifyIdToken(idToken);
  return { uid: decoded.uid };
}
```

`apps/api/src/routes/health.ts`:
```ts
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { HealthResponseSchema } from '@bandwich/api-client';

const route = createRoute({
  method: 'get',
  path: '/health',
  responses: {
    200: { description: 'Service is up', content: { 'application/json': { schema: HealthResponseSchema } } },
  },
});

export function registerHealth(app: OpenAPIHono): void {
  app.openapi(route, (c) => c.json({ status: 'ok' as const }, 200));
}
```

`apps/api/src/routes/auth-session.ts`:
```ts
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import {
  AuthSessionRequestSchema,
  AuthSessionResponseSchema,
  ErrorEnvelopeSchema,
} from '@bandwich/api-client';
import { ApiHttpError } from '../errors.js';

const route = createRoute({
  method: 'post',
  path: '/auth/session',
  request: { body: { content: { 'application/json': { schema: AuthSessionRequestSchema } }, required: true } },
  responses: {
    200: {
      description: 'Verified caller identity',
      content: { 'application/json': { schema: AuthSessionResponseSchema } },
    },
    400: { description: 'Malformed body', content: { 'application/json': { schema: ErrorEnvelopeSchema } } },
    401: { description: 'Invalid token', content: { 'application/json': { schema: ErrorEnvelopeSchema } } },
    501: { description: 'Not implemented yet', content: { 'application/json': { schema: ErrorEnvelopeSchema } } },
  },
});

export function registerAuthSession(app: OpenAPIHono): void {
  app.openapi(route, (_c) => {
    // Scaffold: token verification is wired in src/firebase.ts but not called yet.
    throw new ApiHttpError(501, 'not_implemented', 'Session creation is not implemented yet');
  });
}
```

`apps/api/src/app.ts`:
```ts
import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { envelope, onError } from './errors.js';
import { registerAuthSession } from './routes/auth-session.js';
import { registerHealth } from './routes/health.js';

export function createApp(): OpenAPIHono {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        const first = result.error.issues[0];
        const detail = first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Invalid request';
        return c.json(envelope('bad_request', detail), 400);
      }
      return undefined;
    },
  });

  const origins = (process.env['CORS_ORIGINS'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  app.use('*', cors({ origin: origins.length ? origins : '*' }));

  app.onError(onError);
  app.notFound((c) => c.json(envelope('not_found', 'Not Found'), 404));

  registerHealth(app);
  registerAuthSession(app);

  app.doc('/openapi.json', { openapi: '3.0.0', info: { title: 'Bandwich API', version: '0.0.0' } });
  return app;
}
```

`apps/api/src/index.ts`:
```ts
import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const port = Number(process.env['PORT'] ?? 8080);
serve({ fetch: createApp().fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
```

- [ ] **Step 5: Run health tests**

```bash
pnpm --filter @bandwich/api test -- health
```
Expected: PASS, 3 tests. If Jest reports `SyntaxError: Cannot use import statement outside a module` from `node_modules/hono/...`, the transform pattern in `packages/config-jest/node.cjs` is not matching; print the failing path and widen the pattern. If `@hono/zod-openapi` resolves to its `.cjs` build and complains about a different `zod` instance, add `'^zod$': require.resolve('zod')` under `moduleNameMapper` in `apps/api/jest.config.cjs` (merge with the shared config). Fallback if transformation keeps failing: run Jest in ESM mode by setting `"test": "NODE_OPTIONS=--experimental-vm-modules jest"` and `extensionsToTreatAsEsm: ['.ts']` with swc `module.type: 'es6'` in this package's config only.

- [ ] **Step 6: Write the auth-session tests, including the `test.failing`**

`apps/api/src/auth-session.test.ts`:
```ts
import { createApp } from './app.js';

function post(body: unknown) {
  return createApp().request('/auth/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /auth/session', () => {
  // Specified behaviour. Marked failing until the handler verifies the token.
  // When this starts passing, remove `.failing` so the suite enforces it.
  test.failing('returns the caller userId for a valid Firebase ID token', async () => {
    const res = await post({ idToken: 'valid-token' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: expect.any(String) });
  });

  test('scaffold responds 501 with the error envelope', async () => {
    const res = await post({ idToken: 'anything' });
    expect(res.status).toBe(501);
    expect(await res.json()).toEqual({
      error: { code: 'not_implemented', message: 'Session creation is not implemented yet' },
    });
  });

  test('malformed body returns 400 with the error envelope', async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: { code: string; message: string } };
    expect(json.error.code).toBe('bad_request');
    expect(json.error.message).toContain('idToken');
  });
});
```

- [ ] **Step 7: Run all API checks**

```bash
pnpm --filter @bandwich/api test
pnpm --filter @bandwich/api typecheck
pnpm --filter @bandwich/api lint
pnpm --filter @bandwich/api build
```
Expected: 6 tests pass (the `.failing` test counts as passed); typecheck, lint, build exit 0.

- [ ] **Step 8: Smoke-run the server**

```bash
(cd apps/api && PORT=8099 node dist/index.js &) ; sleep 1
curl -s localhost:8099/health
curl -s -X POST localhost:8099/auth/session -H 'content-type: application/json' -d '{"idToken":"x"}'
kill %1 2>/dev/null || pkill -f "dist/index.js"
```
Expected: `{"status":"ok"}` then the 501 envelope. The server starts without Firebase credentials.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: add @bandwich/api Hono server with health and auth/session routes"
```

---

### Task 4: `@bandwich/mobile` Expo app

**Files:**
- Create: `apps/mobile/` via `create-expo-app`, then edit `package.json`, `app.json`, `tsconfig.json`, `babel.config.js`, `metro.config.js`, `tailwind.config.js`, `global.css`, `nativewind-env.d.ts`, `eslint.config.js`, `jest.config.js`, `.env.example`, `app/_layout.tsx`, `app/index.tsx`, `app/sign-in.tsx`, `src/screens/sign-in.tsx`, `src/auth/firebase.ts`, `src/auth/index.ts`, `src/screens/sign-in.test.tsx`

**Interfaces:**
- Consumes: `@bandwich/config-eslint/react`, `@bandwich/config-typescript/react-native.json`
- Produces: routes `/` (redirects to `/sign-in`) and `/sign-in`; `getIdToken(): Promise<string | null>` in `src/auth/index.ts`; `getFirebaseApp(): FirebaseApp` lazy in `src/auth/firebase.ts`. The `sign-in` screen is a temporary inline placeholder replaced in Task 6.

- [ ] **Step 1: Create the app**

```bash
cd apps
pnpm create expo-app mobile --template blank-typescript
cd mobile
rm -rf .git
```
Expected: `apps/mobile/package.json` with `expo` `~58.x`. Note the exact `react`, `react-native`, `react-dom`, and `react-native-web` versions it installed; Task 5 copies them.

- [ ] **Step 2: Install Expo Router, NativeWind, and friends**

```bash
npx expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar react-native-web react-dom
npx expo install nativewind react-native-reanimated react-native-worklets
npx expo install tailwindcss@^3.4.17 --dev
npx expo install jest-expo jest @types/jest --dev
pnpm add -D @testing-library/react-native@^14.1.1 @bandwich/config-eslint@workspace:* @bandwich/config-typescript@workspace:* eslint eslint-config-expo typescript
pnpm add firebase@^13.5.0
```

Then edit `apps/mobile/package.json`: set `"name": "@bandwich/mobile"`, `"main": "expo-router/entry"`, remove any `"private"` duplication, and set scripts:

```json
"scripts": {
  "dev": "expo start",
  "start": "expo start",
  "android": "expo start --android",
  "ios": "expo start --ios",
  "web": "expo start --web",
  "build": "expo export --platform web",
  "typecheck": "tsc --noEmit",
  "lint": "eslint .",
  "test": "jest"
}
```
Ensure `typescript`, `eslint`, `jest`, `@types/jest` use `"catalog:"` versions (replace whatever Expo wrote) so one TypeScript version is installed. Run `pnpm install` from the repo root afterwards.

- [ ] **Step 3: `app.json`**

Replace `apps/mobile/app.json` with:
```json
{
  "expo": {
    "name": "Bandwich",
    "slug": "bandwich",
    "scheme": "bandwich",
    "version": "0.0.1",
    "orientation": "portrait",
    "userInterfaceStyle": "automatic",
    "newArchEnabled": true,
    "ios": { "supportsTablet": true, "bundleIdentifier": "com.bandwich.app" },
    "android": { "package": "com.bandwich.app" },
    "web": { "bundler": "metro", "output": "static", "favicon": "./assets/favicon.png" },
    "plugins": ["expo-router"],
    "experiments": { "typedRoutes": true }
  }
}
```
Keep the `icon`/`splash` entries the template generated if they reference files that exist.

- [ ] **Step 4: Babel, Metro, Tailwind, CSS, TypeScript, ESLint, Jest configs**

`apps/mobile/babel.config.js`:
```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
```

`apps/mobile/metro.config.js`:
```js
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css', inlineRem: 16 });
```

`apps/mobile/tailwind.config.js`:
```js
const { hairlineWidth } = require('nativewind/theme');

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
      },
      borderWidth: { hairline: hairlineWidth() },
    },
  },
  plugins: [],
};
```

`apps/mobile/global.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 240 5.9% 10%;
  }
  .dark:root {
    --background: 240 10% 3.9%;
    --foreground: 0 0% 98%;
    --card: 240 10% 3.9%;
    --card-foreground: 0 0% 98%;
    --primary: 0 0% 98%;
    --primary-foreground: 240 5.9% 10%;
    --secondary: 240 3.7% 15.9%;
    --secondary-foreground: 0 0% 98%;
    --muted: 240 3.7% 15.9%;
    --muted-foreground: 240 5% 64.9%;
    --accent: 240 3.7% 15.9%;
    --accent-foreground: 0 0% 98%;
    --destructive: 0 72% 51%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 3.7% 15.9%;
    --input: 240 3.7% 15.9%;
    --ring: 240 4.9% 83.9%;
  }
}
```

`apps/mobile/nativewind-env.d.ts`:
```ts
/// <reference types="nativewind/types" />
```

`apps/mobile/tsconfig.json`:
```json
{
  "extends": ["expo/tsconfig.base", "@bandwich/config-typescript/react-native.json"],
  "compilerOptions": {
    "strict": true,
    "types": ["jest"],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.ts", "expo-env.d.ts", "nativewind-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```
If TypeScript 6 rejects an array in `extends`, drop `expo/tsconfig.base` from the array and instead copy its `compilerOptions` entries (`jsx`, `allowJs`, `esModuleInterop`, `moduleResolution`, `resolveJsonModule`, `skipLibCheck`) into this file.

`apps/mobile/eslint.config.js`:
```js
import expo from 'eslint-config-expo/flat';
import react from '@bandwich/config-eslint/react';
import { defineConfig } from 'eslint/config';

export default defineConfig(expo, react, { ignores: ['dist/**', '.expo/**', 'expo-env.d.ts'] });
```
If `eslint-config-expo/flat` is not an array export in the installed version, check `node_modules/eslint-config-expo/package.json` `exports` and import the flat entry it names.

`apps/mobile/jest.config.js`:
```js
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/', '/storybook-static/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css-interop|@rn-primitives/.*|@bandwich/.*)/)',
  ],
  clearMocks: true,
};
```

`apps/mobile/.env.example`:
```
# Firebase web app config (Firebase console > Project settings > Your apps > Web).
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
# API base URL for the running environment.
EXPO_PUBLIC_API_URL=http://localhost:8080
```

- [ ] **Step 5: Routes and auth module**

Delete the template's `App.tsx` and `index.ts` if present.

`apps/mobile/app/_layout.tsx`:
```tsx
import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}
```

`apps/mobile/app/index.tsx`:
```tsx
import { Redirect } from 'expo-router';

export default function Index() {
  return <Redirect href="/sign-in" />;
}
```

`apps/mobile/app/sign-in.tsx` (thin route; Expo Router would treat a `.test` file in `app/` as a route, so screens live in `src/screens/`):
```tsx
export { default } from '@/screens/sign-in';
```

`apps/mobile/src/screens/sign-in.tsx` (temporary, replaced in Task 6):
```tsx
import { Text, View } from 'react-native';

export default function SignInScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <Text testID="sign-in-placeholder" className="text-foreground">
        Sign in
      </Text>
    </View>
  );
}
```

`apps/mobile/src/auth/firebase.ts`:
```ts
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

export function getFirebaseApp(): FirebaseApp {
  if (getApps().length) return getApp();
  return initializeApp({
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'placeholder',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'placeholder.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'placeholder',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? 'placeholder',
  });
}
```

`apps/mobile/src/auth/index.ts`:
```ts
// Scaffold: no sign-in flow yet. Returns null until Firebase Auth is wired.
export async function getIdToken(): Promise<string | null> {
  return null;
}

export { getFirebaseApp } from './firebase';
```

- [ ] **Step 6: Failing route test**

`apps/mobile/src/screens/sign-in.test.tsx`:
```tsx
import { renderRouter, screen } from 'expo-router/testing-library';
import SignInScreen from './sign-in';

test('the sign-in route mounts', async () => {
  renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  expect(await screen.findByTestId('sign-in-placeholder')).toBeTruthy();
});
```

- [ ] **Step 7: Run checks**

```bash
cd /Users/marcwren/Development/atom-dance/bandwich
pnpm install
pnpm --filter @bandwich/mobile test
pnpm --filter @bandwich/mobile typecheck
pnpm --filter @bandwich/mobile lint
```
Expected: 1 test passes; typecheck and lint exit 0. If `expo-router/testing-library` cannot be resolved, confirm `expo-router` is `~58.x` and that `@testing-library/react-native` is `>=14`. If typecheck complains that `process` is undefined, do not add Node types; Expo declares `process.env.EXPO_PUBLIC_*` in the generated `expo-env.d.ts`, so generate it by starting `npx expo start` once and stopping it.

- [ ] **Step 8: Static web export and dev smoke**

```bash
cd apps/mobile
npx expo export --platform web
ls dist/index.html dist/sign-in.html
```
Expected: both files exist (static output renders one HTML per route).

Then start the dev server, open web, and check the placeholder renders:
```bash
npx expo start --web --port 8081
```
Verify "Sign in" renders at `http://localhost:8081/sign-in`, then stop. Optionally press `i` in `npx expo start` to open the iOS simulator if Xcode is installed; no Expo account is required for simulators.

- [ ] **Step 9: Commit**

```bash
cd /Users/marcwren/Development/atom-dance/bandwich
git add -A
git commit -m "feat: add @bandwich/mobile Expo Router app with NativeWind and sign-in placeholder"
```

---

### Task 5: `@bandwich/ui` with React Native Reusables, `SignIn`, Storybook

**Files:**
- Create: `packages/ui/package.json`, `tsconfig.json`, `eslint.config.js`, `jest.config.js`, `babel.config.js`, `components.json`, `tailwind.config.js`, `postcss.config.cjs`, `global.css`, `nativewind-env.d.ts`, `src/lib/utils.ts`, `src/components/ui/text.tsx`, `src/components/ui/button.tsx`, `src/components/sign-in.tsx`, `src/components/sign-in.stories.tsx`, `src/index.ts`, `src/components/sign-in.test.tsx`, `.storybook/main.ts`, `.storybook/preview.tsx`

**Interfaces:**
- Consumes: versions of `react`, `react-native`, `react-dom`, `react-native-web`, `expo`, `nativewind`, `react-native-reanimated`, `react-native-worklets`, `react-native-safe-area-context` from `apps/mobile/package.json` (Task 4)
- Produces: `SignIn` component: `({ onGoogle: () => void; onApple: () => void; loading?: boolean; error?: string }) => JSX.Element`; exported from `@bandwich/ui` along with `Button`, `Text`, `cn`.

- [ ] **Step 1: Package files**

`packages/ui/package.json` (replace every `COPY_FROM_MOBILE` with the exact version string in `apps/mobile/package.json`):
```json
{
  "name": "@bandwich/ui",
  "version": "0.0.0",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "react-native": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "test": "jest",
    "storybook": "storybook dev -p 6006",
    "build-storybook": "storybook build"
  },
  "dependencies": {
    "@rn-primitives/slot": "^1.5.2",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "tailwind-merge": "^3.5.0"
  },
  "peerDependencies": {
    "nativewind": "*",
    "react": "*",
    "react-native": "*"
  },
  "devDependencies": {
    "@babel/plugin-proposal-export-namespace-from": "^7.18.9",
    "@bandwich/config-eslint": "workspace:*",
    "@bandwich/config-typescript": "workspace:*",
    "@storybook/react-native-web-vite": "^11.0.4",
    "@testing-library/react-native": "^14.1.1",
    "@types/jest": "catalog:",
    "@types/react": "COPY_FROM_MOBILE",
    "autoprefixer": "^10.4.21",
    "babel-preset-expo": "COPY_FROM_MOBILE_OR_LATEST",
    "eslint": "catalog:",
    "expo": "COPY_FROM_MOBILE",
    "jest": "catalog:",
    "jest-expo": "COPY_FROM_MOBILE",
    "nativewind": "COPY_FROM_MOBILE",
    "postcss": "^8.5.6",
    "react": "COPY_FROM_MOBILE",
    "react-dom": "COPY_FROM_MOBILE",
    "react-native": "COPY_FROM_MOBILE",
    "react-native-reanimated": "COPY_FROM_MOBILE",
    "react-native-safe-area-context": "COPY_FROM_MOBILE",
    "react-native-web": "COPY_FROM_MOBILE",
    "react-native-worklets": "COPY_FROM_MOBILE",
    "storybook": "^11.0.4",
    "tailwindcss": "^3.4.17",
    "typescript": "catalog:",
    "vite": "^7.1.0"
  }
}
```
Run `npm view babel-preset-expo version` for `babel-preset-expo` if it is not a direct dependency of the mobile app.

`packages/ui/tsconfig.json`:
```json
{
  "extends": "@bandwich/config-typescript/react-native.json",
  "compilerOptions": { "types": ["jest"], "paths": { "@/*": ["./src/*"] } },
  "include": ["src", ".storybook", "nativewind-env.d.ts"]
}
```

`packages/ui/eslint.config.js`:
```js
import react from '@bandwich/config-eslint/react';
export default react;
```

`packages/ui/babel.config.js`:
```js
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
```

`packages/ui/jest.config.js`:
```js
/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.{ts,tsx}'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.expo/', '/storybook-static/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css-interop|@rn-primitives/.*)/)',
  ],
  clearMocks: true,
};
```

`packages/ui/components.json`:
```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "tailwind.config.js",
    "css": "global.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  }
}
```

`packages/ui/tailwind.config.js`: identical to `apps/mobile/tailwind.config.js` except `content: ['./src/**/*.{ts,tsx}', './.storybook/**/*.{ts,tsx}']`.

`packages/ui/global.css`: identical to `apps/mobile/global.css`.

`packages/ui/nativewind-env.d.ts`:
```ts
/// <reference types="nativewind/types" />
```

`packages/ui/postcss.config.cjs`:
```js
module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };
```

`packages/ui/src/lib/utils.ts`:
```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 2: Install and add RNR `text` and `button`**

```bash
cd /Users/marcwren/Development/atom-dance/bandwich && pnpm install
cd packages/ui
pnpm dlx @react-native-reusables/cli@latest add text button --yes
```
Expected: `src/components/ui/text.tsx` and `src/components/ui/button.tsx` created. If the CLI refuses because it cannot detect a project, fetch the registry items directly:

```bash
node -e '
const fs=require("fs");const path=require("path");
(async()=>{for(const n of ["text","button"]){
  const r=await fetch(`https://reactnativereusables.com/r/nativewind/${n}.json`);const j=await r.json();
  for(const f of j.files){const target=path.join("src","components","ui",path.basename(f.path));
    fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,f.content);console.log("wrote",target);}}})()'
```

Then normalise import paths so Metro (which does not read this package's tsconfig `paths`) can resolve them:
```bash
sed -i '' "s#from '@/lib/utils'#from '../../lib/utils'#; s#from '@/components/ui/text'#from './text'#" src/components/ui/*.tsx
grep -n "from '@/" src/components/ui/*.tsx && echo "FIX remaining aliases" || echo "aliases clear"
```
Install any dependency the generated files import that is not yet in `package.json` (expected: none beyond `@rn-primitives/slot`, `class-variance-authority`).

- [ ] **Step 3: Failing `SignIn` test**

`packages/ui/src/components/sign-in.test.tsx`:
```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  test('renders both provider buttons and fires callbacks', () => {
    const onGoogle = jest.fn();
    const onApple = jest.fn();
    render(<SignIn onGoogle={onGoogle} onApple={onApple} />);
    fireEvent.press(screen.getByRole('button', { name: /continue with google/i }));
    fireEvent.press(screen.getByRole('button', { name: /continue with apple/i }));
    expect(onGoogle).toHaveBeenCalledTimes(1);
    expect(onApple).toHaveBeenCalledTimes(1);
  });

  test('loading disables both buttons and shows a spinner', () => {
    const onGoogle = jest.fn();
    render(<SignIn onGoogle={onGoogle} onApple={jest.fn()} loading />);
    const google = screen.getByRole('button', { name: /continue with google/i });
    expect(google).toBeDisabled();
    expect(screen.getByRole('button', { name: /continue with apple/i })).toBeDisabled();
    fireEvent.press(google);
    expect(onGoogle).not.toHaveBeenCalled();
    expect(screen.getByTestId('sign-in-spinner')).toBeTruthy();
  });

  test('error renders the message', () => {
    render(<SignIn onGoogle={jest.fn()} onApple={jest.fn()} error="Something broke" />);
    expect(screen.getByText('Something broke')).toBeTruthy();
    expect(screen.queryByTestId('sign-in-spinner')).toBeNull();
  });
});
```

- [ ] **Step 4: Run to verify failure**

```bash
pnpm --filter @bandwich/ui test
```
Expected: FAIL, cannot find `./sign-in`.

- [ ] **Step 5: Implement `SignIn` and the index**

`packages/ui/src/components/sign-in.tsx`:
```tsx
import { ActivityIndicator, View } from 'react-native';
import { Button } from './ui/button';
import { Text } from './ui/text';

export interface SignInProps {
  onGoogle: () => void;
  onApple: () => void;
  loading?: boolean;
  error?: string;
}

export function SignIn({ onGoogle, onApple, loading = false, error }: SignInProps) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-6">
      <Text className="text-2xl font-semibold text-foreground">Bandwich</Text>
      <Text className="text-muted-foreground">Sign in to continue</Text>

      <View className="w-full max-w-sm gap-3 pt-4">
        <Button accessibilityLabel="Continue with Google" disabled={loading} onPress={onGoogle}>
          <Text>Continue with Google</Text>
        </Button>
        <Button
          variant="secondary"
          accessibilityLabel="Continue with Apple"
          disabled={loading}
          onPress={onApple}
        >
          <Text>Continue with Apple</Text>
        </Button>
      </View>

      {loading ? <ActivityIndicator testID="sign-in-spinner" accessibilityLabel="Signing in" /> : null}
      {error ? (
        <Text accessibilityRole="alert" className="text-destructive">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
```

`packages/ui/src/index.ts`:
```ts
export { Button } from './components/ui/button';
export { Text } from './components/ui/text';
export { SignIn, type SignInProps } from './components/sign-in';
export { cn } from './lib/utils';
```

If the generated `button.tsx` does not set `accessibilityRole="button"` on its `Pressable`, add `role="button"` to the `Pressable` so `getByRole('button')` works. If `Button`'s props type does not accept `accessibilityLabel`, it extends `PressableProps` and should; otherwise pass `aria-label`.

- [ ] **Step 6: Run checks**

```bash
pnpm --filter @bandwich/ui test
pnpm --filter @bandwich/ui typecheck
pnpm --filter @bandwich/ui lint
```
Expected: 3 tests pass; typecheck and lint exit 0.

- [ ] **Step 7: Storybook**

`packages/ui/.storybook/main.ts`:
```ts
import { defineMain } from '@storybook/react-native-web-vite/node';

export default defineMain({
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: [],
  framework: {
    name: '@storybook/react-native-web-vite',
    options: {
      modulesToTranspile: ['nativewind', 'react-native-css-interop', '@rn-primitives/slot'],
      pluginReactOptions: {
        jsxRuntime: 'automatic',
        jsxImportSource: 'nativewind',
        babel: {
          plugins: ['@babel/plugin-proposal-export-namespace-from', 'react-native-reanimated/plugin'],
          presets: [],
        },
      },
    },
  },
});
```

`packages/ui/.storybook/preview.tsx`:
```tsx
import { definePreview } from '@storybook/react-native-web-vite';
import '../global.css';

export default definePreview({
  addons: [],
  parameters: { layout: 'fullscreen' },
});
```

`packages/ui/src/components/sign-in.stories.tsx`:
```tsx
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { SignIn } from './sign-in';

const meta = {
  title: 'Auth/SignIn',
  component: SignIn,
  args: { onGoogle: () => {}, onApple: () => {} },
} satisfies Meta<typeof SignIn>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Loading: Story = { args: { loading: true } };
export const Error: Story = { args: { error: 'Could not sign in. Try again.' } };
```

If `definePreview`/`defineMain` are not exported by the installed version, fall back to CSF 3: `main.ts` exports `const config: StorybookConfig = {...}` typed from `@storybook/react-native-web-vite`, and `preview.tsx` exports `const preview: Preview = { parameters: {...} }`.

Run:
```bash
pnpm --filter @bandwich/ui build-storybook
ls packages/ui/storybook-static/index.html
```
Expected: build exits 0 and the file exists. Then run `pnpm --filter @bandwich/ui storybook`, open `http://localhost:6006`, confirm the three `Auth/SignIn` stories render with Tailwind styling (buttons have background colour, not unstyled). If styles are missing, confirm `global.css` is imported in `preview.tsx` and `.storybook` is in the Tailwind `content` globs.

- [ ] **Step 8: Commit**

```bash
cd /Users/marcwren/Development/atom-dance/bandwich
git add -A
git commit -m "feat: add @bandwich/ui with React Native Reusables, SignIn, and Storybook"
```

---

### Task 6: Wire `SignIn` into the mobile app

**Files:**
- Modify: `apps/mobile/package.json` (add `@bandwich/ui`), `apps/mobile/src/screens/sign-in.tsx`, `apps/mobile/src/screens/sign-in.test.tsx`

**Interfaces:**
- Consumes: `SignIn` from `@bandwich/ui` (Task 5); `getIdToken` from `src/auth` (Task 4)
- Produces: `/sign-in` renders the shared component with local `loading`/`error` state.

- [ ] **Step 1: Add the dependency**

```bash
cd apps/mobile && pnpm add @bandwich/ui@workspace:* && cd ../..
```

- [ ] **Step 2: Update the test first**

Replace `apps/mobile/src/screens/sign-in.test.tsx`:
```tsx
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import SignInScreen from './sign-in';

test('the sign-in route mounts the shared SignIn component', async () => {
  renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  expect(await screen.findByRole('button', { name: /continue with google/i })).toBeTruthy();
  expect(screen.getByRole('button', { name: /continue with apple/i })).toBeTruthy();
});

test('pressing a provider button does not crash while sign-in is unimplemented', async () => {
  renderRouter({ 'sign-in': SignInScreen }, { initialUrl: '/sign-in' });
  fireEvent.press(await screen.findByRole('button', { name: /continue with google/i }));
  expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
});
```

Run `pnpm --filter @bandwich/mobile test`. Expected: FAIL, no button role found.

- [ ] **Step 3: Replace the screen**

`apps/mobile/src/screens/sign-in.tsx` (the route file `app/sign-in.tsx` keeps re-exporting it):
```tsx
import { useCallback, useState } from 'react';
import { SignIn } from '@bandwich/ui';
import { getIdToken } from '@/auth';

export default function SignInScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const notYet = useCallback(async (provider: 'google' | 'apple') => {
    setLoading(true);
    setError(undefined);
    try {
      const token = await getIdToken();
      console.log(`[sign-in] ${provider} pressed; token=${token}`);
    } finally {
      setLoading(false);
    }
  }, []);

  return <SignIn onGoogle={() => void notYet('google')} onApple={() => void notYet('apple')} loading={loading} error={error} />;
}
```

If Metro cannot resolve `@/auth`, replace it with `../src/auth`. The `error` state is wired so the screen is complete; nothing sets it yet.

- [ ] **Step 4: Run checks and web export**

```bash
pnpm --filter @bandwich/mobile test
pnpm --filter @bandwich/mobile typecheck
pnpm --filter @bandwich/mobile lint
cd apps/mobile && npx expo export --platform web && ls dist/sign-in.html && cd ../..
```
Expected: 2 tests pass; typecheck, lint, export exit 0. Start `npx expo start --web` and confirm the styled buttons render at `/sign-in`. If the component renders unstyled, confirm `../../packages/ui/src/**/*.{ts,tsx}` is in `apps/mobile/tailwind.config.js` `content` and restart with `npx expo start --clear`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: render shared SignIn component on the mobile sign-in route"
```

---

### Task 7: Database boundary package and local Postgres container

**Files:**
- Create: `packages/db/package.json`, `packages/db/README.md`, `docker-compose.yml`, `.env.example`

**Interfaces:**
- Consumes: none
- Produces: `docker compose up -d` starts a `postgres` service on `localhost:5432` with a named volume. Nothing in the repo connects to it.

This task writes no schema, SQL, role, or migration. The PostgreSQL major version is a human decision; the compose file reads it from `.env`.

- [ ] **Step 1: `packages/db`**

`packages/db/package.json`:
```json
{
  "name": "@bandwich/db",
  "version": "0.0.0",
  "private": true,
  "description": "Database layer. Human-owned; see README.md and CLAUDE.md."
}
```

`packages/db/README.md`:
```markdown
# @bandwich/db

This package is the boundary for the database layer and is **human-owned**
under the project `CLAUDE.md` mentor-mode rules. AI agents do not add schema,
migrations, SQL, roles, policies, indexes, fixtures, or database tests here
unless explicitly delegated for a specific task.

## Open decisions (see docs/decisions/0001-hosting-platform.md)

- PostgreSQL major version (set `POSTGRES_IMAGE_TAG` in the root `.env`)
- Data access layer details on top of raw SQL
- Migration tool and deployment ordering
- Connection pooling strategy for the Cloud SQL micro tier
- Role layout: application vs migrations
- Direction of database-to-TypeScript type generation
- Database testing strategy (separate project)

## Local Postgres

    cp .env.example .env   # at the repo root; set POSTGRES_IMAGE_TAG
    docker compose up -d
    docker compose ps
```

- [ ] **Step 2: Root `.env.example` and `docker-compose.yml`**

`.env.example`:
```
# PostgreSQL image tag for the local container, e.g. "18" or "17.6".
# Human-owned decision: see docs/decisions/0001-hosting-platform.md (open decisions).
POSTGRES_IMAGE_TAG=
POSTGRES_USER=bandwich
POSTGRES_PASSWORD=bandwich
POSTGRES_DB=bandwich
POSTGRES_PORT=5432
```

`docker-compose.yml`:
```yaml
services:
  postgres:
    image: postgres:${POSTGRES_IMAGE_TAG:?set POSTGRES_IMAGE_TAG in .env (see docs/decisions/0001-hosting-platform.md)}
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-bandwich}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-bandwich}
      POSTGRES_DB: ${POSTGRES_DB:-bandwich}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - postgres-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-bandwich} -d ${POSTGRES_DB:-bandwich}"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  postgres-data:
```

- [ ] **Step 3: Verify the compose file without choosing a version**

```bash
docker compose config 2>&1 | head -3
```
Expected: an error naming `POSTGRES_IMAGE_TAG` (the human has not set it yet). Then prove the file is otherwise valid:
```bash
POSTGRES_IMAGE_TAG=18 docker compose config >/dev/null && echo "compose valid"
```
Expected: `compose valid`. Do not start the container with an arbitrary version; starting it is the human's step after choosing.

- [ ] **Step 4: Commit**

```bash
pnpm install   # registers packages/db in the workspace
git add -A
git commit -m "chore: add human-owned db boundary package and local Postgres compose file"
```

---

### Task 8: Pre-commit hooks and CI

**Files:**
- Modify: `package.json` (root): add `husky`, `lint-staged`, `prepare` script, `lint-staged` config
- Create: `.husky/pre-commit`, `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: root scripts from Task 1
- Produces: pre-commit runs ESLint and Prettier on staged files; CI runs `turbo run lint typecheck test` on pull requests.

- [ ] **Step 1: Install and initialise Husky**

```bash
pnpm add -D -w husky lint-staged
pnpm exec husky init
```
Expected: `.husky/pre-commit` exists and root `package.json` has `"prepare": "husky"`.

- [ ] **Step 2: Configure lint-staged and the hook**

Add to root `package.json`:
```json
"lint-staged": {
  "*.{js,cjs,mjs,ts,tsx}": ["eslint --fix --no-warn-ignored", "prettier --write"],
  "*.{json,md,yml,yaml,css}": ["prettier --write"]
}
```
Also add `"eslint": "catalog:"` and `"@bandwich/config-eslint": "workspace:*"` to root `devDependencies`, and create a root `eslint.config.js`:
```js
import base from '@bandwich/config-eslint/base';
export default base;
```
ESLint 10 looks up config from each file's directory, so package-level configs still win inside `apps/*` and `packages/*`; the root config covers root-level files.

Write `.husky/pre-commit`:
```
pnpm exec lint-staged
```

- [ ] **Step 3: Verify the hook**

```bash
pnpm install
printf 'export const   x = 1\n' > packages/api-client/src/hook-check.ts
git add packages/api-client/src/hook-check.ts
git commit -m "test: hook check" && git show --stat HEAD | tail -3
cat packages/api-client/src/hook-check.ts
```
Expected: the commit succeeds and the file content is reformatted to `export const x = 1;`. Then remove the probe:
```bash
git rm -q packages/api-client/src/hook-check.ts
git commit -m "test: remove hook check file"
```

- [ ] **Step 4: GitHub Actions workflow**

`.github/workflows/ci.yml`:
```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm turbo run lint typecheck test
      - run: pnpm format:check
```

- [ ] **Step 5: Validate the workflow locally as far as possible**

```bash
pnpm install --frozen-lockfile
pnpm turbo run lint typecheck test
pnpm format:check
```
Expected: all exit 0. If `format:check` fails, run `pnpm format` once and include the result in this task's commit.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "chore: add husky pre-commit with lint-staged and GitHub Actions CI"
```

---

### Task 9: Acceptance verification

**Files:**
- Modify: `README.md` only if a command documented there turned out wrong.

**Interfaces:** none new.

- [ ] **Step 1: Clean install and full pipeline**

```bash
rm -rf node_modules apps/*/node_modules packages/*/node_modules
pnpm install --frozen-lockfile
pnpm turbo run lint typecheck test build
```
Expected: every task green. Record the test counts: api-client 10, api 6, ui 3, mobile 2.

- [ ] **Step 2: Walk the acceptance criteria from the spec**

| # | Criterion | Command | Expected |
|---|---|---|---|
| 1 | SignIn pure component in Storybook | `pnpm --filter @bandwich/ui build-storybook` | exits 0; three Auth/SignIn stories |
| 2 | Sign-in renders on web | `cd apps/mobile && npx expo start --web` | buttons render at `/sign-in`; simulator via `i` if Xcode present |
| 3 | `POST /auth/session` exists with `test.failing` | `pnpm --filter @bandwich/api test` | 6 pass incl. the failing-marked spec |
| 4 | Compose starts Postgres | `POSTGRES_IMAGE_TAG=18 docker compose config` | valid; actual `up` is the human's step after choosing the version |
| 5 | lint, typecheck, test pass | `pnpm turbo run lint typecheck test` | exit 0 |
| 6 | lint-staged on commit | Task 8 Step 3 | reformatted file committed |
| 7 | GitHub Actions on PR | `.github/workflows/ci.yml` | present; runs on first PR |

- [ ] **Step 3: Report**

Write the results of Steps 1 and 2 into `.sdd/scaffold-verification.md` (git-ignored) and report them in the task summary, noting anything that deviated from the plan (version substitutions, fallbacks used).

- [ ] **Step 4: Commit any README corrections**

```bash
git add README.md
git diff --cached --quiet || git commit -m "docs: correct scaffold README commands"
```

---

## Self-Review

**Spec coverage.** Acceptance criteria 1 (Task 5), 2 (Tasks 4, 6), 3 (Task 3), 4 (Task 7), 5 (Tasks 1 to 8, verified in 9), 6 (Task 8), 7 (Task 8). Spec components: `SignIn` (Task 5), `sign-in` route and `src/auth/` (Tasks 4, 6), API routes, envelope, lazy Firebase Admin, OpenAPI doc (Task 3), api-client schemas, client, `ApiError` (Task 2), `packages/db` README and compose (Task 7), config packages (Task 2), Husky, lint-staged, CI (Task 8), Storybook (Task 5). Firebase configuration table: `.env.example` files in Tasks 3 and 4.

**Placeholder scan.** `COPY_FROM_MOBILE` in Task 5 is an explicit instruction to copy exact versions from `apps/mobile/package.json`, not a placeholder to be filled later. No TBD/TODO.

**Type consistency.** `createApp()` is used by both API test files; `SignIn` props match between Task 5 component, test, stories, and Task 6 screen; `ApiError(status, code, message)` constructor matches tests; `getIdToken(): Promise<string | null>` matches Task 6 usage.

**Boundary scan.** "role" appears only as accessibility role; "function" only as JS; "schema" only as Zod/OpenAPI schema; "fixture", "seed", "migration", "SQL", "bucket", "table", "index" do not appear as database work. Task 7's compose file configures a container and sets no schema, role, or extension. The PostgreSQL version is deliberately left to the human via `POSTGRES_IMAGE_TAG`.

**Known risks for the implementer.** Jest transforming ESM-only Hono (Task 3 Step 5 has the fallback); RNR CLI behaviour in a non-app package (Task 5 Step 2 has the registry fallback); `eslint-config-expo` flat export name and `eslint-plugin-react-hooks` v7 config key (Tasks 2 and 4 name the check); TypeScript 6 `extends` array (Task 4 Step 4 names the fallback).
