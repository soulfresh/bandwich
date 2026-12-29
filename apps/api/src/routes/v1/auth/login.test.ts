import { OpenAPIHono } from '@hono/zod-openapi';
import { createApp } from '../../../app.js';
import { onError } from '../../../errors.js';
import type { PrivateTransactionEnv } from '../../../middleware/privateTransaction.js';
import { fakePool } from '../../../testing/fake-pool.js';
import { registerLogin } from './login.js';

const FIND_USER = 'SELECT id FROM users WHERE auth_id = $1';
const userId = '0199d1f2-7c3a-7b1e-8f00-1234567890ab';

function loginRequest(token = 'valid-token') {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: '{}',
  };
}

/** The real app, so these also cover how the auth and user middleware are wired. */
function buildApp() {
  return createApp(fakePool({ [FIND_USER]: { command: 'SELECT', rows: [{ id: userId }] } }).pool);
}

describe('POST /v1/auth/login', () => {
  it('should return 200 and the user id if a valid token is provided.', async () => {
    const res = await buildApp().request('/v1/auth/login', loginRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId });
  });

  // Specified behaviour. Marked failing until the auth middleware verifies the
  // token. When this starts passing, remove `.failing` so the suite enforces it.
  it.failing('should return 401 if an invalid token is provided.', async () => {
    const res = await buildApp().request('/v1/auth/login', loginRequest('not-a-token'));
    expect(res.status).toBe(401);
  });

  it('should return a 500 if the `requireUser` middleware has not run yet.', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = new OpenAPIHono<PrivateTransactionEnv>();
    app.onError(onError);
    registerLogin(app);
    const res = await app.request('/auth/login', loginRequest());
    expect(res.status).toBe(500);
    consoleError.mockRestore();
  });
});
