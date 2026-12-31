import { Pool } from 'pg';
import { logger } from '../logger.js';
import { requestContext } from '../request-context.js';

const getEnvNumber = (key: string, fallback: number) => {
  const max = Number(process.env[key]);
  return max <= 0 || isNaN(max) ? fallback : max;
};

export const initDBConnection = () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: getEnvNumber('DB_POOL_MAX', 1),
    connectionTimeoutMillis: getEnvNumber('DB_CONNECTION_TIMEOUT_MS', 5_000),
    idleTimeoutMillis: getEnvNumber('DB_IDLE_TIMEOUT_MS', 10_000),
  });

  // Emitted when an idle connection drops, such as during a database restart.
  // Without a listener it would crash the process. The pool has already
  // discarded the client, so logging is enough. The connection is idle, so it
  // belongs to no request, but the event can carry the details of the request
  // that opened it.
  pool.on('error', (error) => {
    requestContext.run(undefined, () => logger.error('Idle database connection failed', error));
  });

  return pool;
};
