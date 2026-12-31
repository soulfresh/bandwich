import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createShutdown } from './shutdown.js';
import { initDBConnection } from './db/connection.js';
import { logger } from './logger.js';

// Cloud Run sends SIGKILL 10 seconds after SIGTERM.
const SHUTDOWN_DEADLINE_MS = 8_000;

const connection = initDBConnection();

const port = Number(process.env.PORT ?? 8080);
const server = serve({ fetch: createApp(connection).fetch, port }, (info) => {
  logger.info(`API listening on http://localhost:${info.port}`);
});

const shutdown = createShutdown({ server, pool: connection, deadlineMs: SHUTDOWN_DEADLINE_MS });
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
