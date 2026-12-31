# apps/mobile

Expo SDK 58 app for iOS, Android, and static web. Repo-wide rules live in
the root `CLAUDE.md` and `docs/conventions.md`; this file adds only what is
specific to working inside this app.

## Expo changes every SDK release

Do not write Expo, EAS, or React Native code from memory. Read the `expo`
major version in `package.json`, then consult the matching docs at
`https://docs.expo.dev/versions/v<major>.0.0/`. For anything else, start from
`https://docs.expo.dev/llms.txt`, which indexes the docs and corrects common
model misconceptions.

## Commands (run from this directory unless noted)

```bash
npx expo install <package>   # Expo-managed packages; then `pnpm install` at the repo root
npx expo start               # dev server; `i` / `a` open simulators, no account needed
npx expo export --platform web
npx expo-doctor              # diagnose dependency and config issues
pnpm lint && pnpm typecheck && pnpm test
```

`./bw dev mobile` at the repo root builds the workspace packages this app
imports from `dist`, then runs `expo start` with any arguments you add
(`./bw dev mobile --web`).

## Layout

- Routes live in `app/`. Every file there is a screen, so route files are
  one-line re-exports: `export { default } from '@/screens/<name>';`
- Screens, hooks, utils, and colocated `*.test.tsx` files live in `src/`.
  Never place a test file in `app/`.
- App-wide services live in `src/services/<name>/`: `auth` and `logging`.
- `@/*` resolves to `src/*` in this app only.
- Shared components come from `@bandwich/ui`; API calls go through
  `@bandwich/api-client`; Firebase is only touched via `src/services/auth/`.

## Native code

- `ios/` and `android/` are generated (Continuous Native Generation). Do not
  create or edit them. Configure native behaviour in `app.json` and config
  plugins.
- Expo Go only includes its bundled native modules. A library with native
  code needs a development build, which this project has deferred along
  with EAS. Flag it rather than adding such a library.
