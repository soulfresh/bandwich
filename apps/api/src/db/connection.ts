import { Pool } from 'pg';

const poolMax = () => {
  const max = Number(process.env.DB_POOL_MAX);
  return max <= 0 || isNaN(max) ? 1 : max;
};

export const initDBConnection = () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: poolMax(),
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
