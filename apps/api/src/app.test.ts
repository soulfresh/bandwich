import { Pool } from 'pg';
import { createApp } from './app.js';

// Never queried here, so it never opens a connection.
const pool = new Pool();

describe('GET /docs', () => {
  test('serves a Swagger UI page that loads /openapi.json', async () => {
    const res = await createApp(pool).request('/docs');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('SwaggerUIBundle');
    expect(html).toContain('/openapi.json');
  });
});
