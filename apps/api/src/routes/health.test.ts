import { createApp } from '../app.js';

describe('GET /health', () => {
  test('returns { status: "ok" }', async () => {
    const res = await createApp().request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  test('unknown route returns the error envelope with 404', async () => {
    const res = await createApp().request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'not_found', message: 'Not Found' } });
  });

  test('GET /openapi.json serves the document', async () => {
    const res = await createApp().request('/openapi.json');
    expect(res.status).toBe(200);
    const doc = (await res.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(['/health', '/v1/auth/session']));
  });
});
