import type { LogLevel } from '@bandwich/logger';
import { logger } from '../logger.js';

/**
 * Show the logs for part of a test, which is otherwise silent.
 *
 * Test-only: excluded from the build by tsconfig.build.json.
 */
export async function withLogs<T>(fn: () => T | Promise<T>, level: LogLevel = 'debug'): Promise<T> {
  const previous = logger.level;
  logger.level = level;
  try {
    return await fn();
  } finally {
    logger.level = previous;
  }
}
