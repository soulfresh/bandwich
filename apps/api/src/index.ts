import { serve } from '@hono/node-server';
import { createApp } from './app.js';
// TODO Don't import from middleware/auth here. Move db setup somewhere that
// makes sense to import here.
import { initDBConnection } from './middleware/auth.js';

// TODO What do we do about shutdown?
const connection = initDBConnection();

const port = Number(process.env['PORT'] ?? 8080);
serve({ fetch: createApp(connection).fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
