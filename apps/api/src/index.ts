import { serve } from '@hono/node-server';
import { Pool } from 'pg';
import { createApp } from './app.js';

const poolMax = () => {
  const max = Number(process.env.DB_POOL_MAX);
  return max <= 0 || isNaN(max) ? 1 : max;
};

export const initDBConnection = () => {
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: poolMax(),
  });
};

// TODO What do we do about shutdown?
const connection = initDBConnection();

const port = Number(process.env['PORT'] ?? 8080);
serve({ fetch: createApp(connection).fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
