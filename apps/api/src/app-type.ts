import type { createApp } from './app.js';

/**
 * Every route the API serves, for the typed client in `packages/api-client`.
 * It is read from `dist/`, so run `./bw gen routes` after changing a route.
 */
export type AppType = ReturnType<typeof createApp>;
