import { Pool } from 'pg';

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
  // discarded the client, so logging is enough. Log only the message: pg-pool
  // attaches the whole client to the error.
  pool.on('error', (error) => {
    console.error(`Idle database connection failed: ${error.message}`);
  });

  return pool;
};
