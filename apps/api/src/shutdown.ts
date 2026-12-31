import type { Pool } from 'pg';
import { logger } from './logger.js';

type ShutdownOptions = {
  server: { close(callback: (error?: Error) => void): unknown };
  pool: Pick<Pool, 'end'>;
  /** How long to wait before forcing an exit. Keep below the platform's SIGKILL delay. */
  deadlineMs: number;
  /** Replaceable for tests. */
  exit?: (code: number) => void;
};

/**
 * Build a signal handler that stops the HTTP server, waits for in-flight
 * requests, then ends the pool. The order matters: an ended pool rejects new
 * checkouts and never serves the ones already queued.
 *
 * On completion the process exits by itself once nothing is left open. If the
 * deadline passes first, it is forced to exit with code 1. Repeated signals are
 * ignored.
 */
export function createShutdown({
  server,
  pool,
  deadlineMs,
  exit = (code) => process.exit(code),
}: ShutdownOptions) {
  let started = false;

  return async (signal: NodeJS.Signals): Promise<void> => {
    if (started) return;
    started = true;
    logger.info(`${signal} received, shutting down`);

    // unref() so that the timer alone does not keep the process alive. It is
    // never cleared, so it also covers anything still open after the pool ends.
    setTimeout(() => {
      logger.error(`Shutdown did not finish within ${deadlineMs}ms, forcing exit`);
      exit(1);
    }, deadlineMs).unref();

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    } catch (error) {
      logger.error('Failed to close the HTTP server', error);
      process.exitCode = 1;
    }

    try {
      await pool.end();
    } catch (error) {
      logger.error('Failed to end the database pool', error);
      process.exitCode = 1;
    }
  };
}
