# Bandwich

Band management app. Monorepo managed with pnpm and Turborepo.

- `apps/mobile` – Expo app (iOS, Android, static web)
- `apps/api` – Hono API on Node
- `packages/ui` – shared React Native components and Storybook
- `packages/api-schemas` – Zod schemas for API requests and responses
- `packages/api-client` – typed API client
- `packages/db` – database layer (human-owned, see CLAUDE.md)
- `packages/config-*` – shared TypeScript, ESLint, and Jest configuration

## Setup

    nvm use
    corepack enable                 # pnpm 12 is selected from packageManager (alternative: npm install -g pnpm@12, fails with EEXIST if pnpm is a corepack shim)
    pnpm install
    cp .env.example .env            # optional: local Postgres credentials and port

The API and the app read committed defaults from their `.env.development`, which
sign in through the local Auth emulator. To change a value on your machine, put
only that value in a `.env.local` beside it.

## Commands

    ./bw dev all      # the two commands below in one terminal; Ctrl-C stops both
    ./bw dev api      # PostgreSQL, Auth emulator, migrations, then the API
    ./bw dev mobile   # Expo dev server (interactive); extra arguments go to `expo start`, e.g. --web
    pnpm dev:api      # API server + watchers for its packages and api-client, one terminal, Ctrl-C stops all
    ./bw gen routes   # update the route types api-client reads, after changing a route
    ./bw gen api route   # create an API route with its schemas, test, client method and mock; asks what it needs
    ./bw dev ui       # Storybook for packages/ui; extra arguments go to `storybook dev`
    pnpm lint
    pnpm typecheck
    pnpm test
    docker compose up -d
