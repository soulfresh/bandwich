import { createApp } from '../../../app.js';

function post(body: unknown) {
  return createApp().request('/v1/auth/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /v1/auth/session', () => {
  // Specified behaviour. Marked failing until the handler verifies the token.
  // When this starts passing, remove `.failing` so the suite enforces it.
  test.failing('returns the caller userId for a valid Firebase ID token', async () => {
    const res = await post({ idToken: 'valid-token' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: expect.any(String) });
  });

  test('scaffold responds 501 with the error envelope', async () => {
    const res = await post({ idToken: 'anything' });
    expect(res.status).toBe(501);
    expect(await res.json()).toEqual({
      error: { code: 'not_implemented', message: 'Session creation is not implemented yet' },
    });
  });

  test('malformed body returns 400 with the error envelope', async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: { code: string; message: string } };
    expect(json.error.code).toBe('bad_request');
    expect(json.error.message).toContain('idToken');
  });
});
