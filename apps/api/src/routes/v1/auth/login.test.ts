import { OpenAPIHono } from '@hono/zod-openapi';
import { createApp } from '../../../app.js';
import { onError } from '../../../errors.js';
import { mount } from '../../../define-route.js';
import type { PrivateTransactionEnv } from '../../../middleware/privateTransaction.js';
import { authHeaders } from '../../../testing/auth.js';
import { fakePoolWithUser, TEST_USER_ID } from '../../../testing/fake-pool.js';
import { login } from './login.js';

jest.mock('../../../firebase.js');

function loginRequest(token?: string) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders(token) },
    body: '{}',
  };
}

/** The real app, so these also cover how the auth and user middleware are wired. */
function buildApp() {
  return createApp(fakePoolWithUser().pool);
}

describe('POST /v1/auth/login', () => {
  it('should return 200 and the user id if a valid token is provided.', async () => {
    const res = await buildApp().request('/v1/auth/login', loginRequest());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: TEST_USER_ID });
  });

  it('should return 401 if an invalid token is provided.', async () => {
    const res = await buildApp().request('/v1/auth/login', loginRequest('not-a-token'));
    expect(res.status).toBe(401);
  });

  it('should return a 500 if the `requireUser` middleware has not run yet.', async () => {
    const app = new OpenAPIHono<PrivateTransactionEnv>();
    app.onError(onError);
    mount(app, [login]);
    const res = await app.request('/auth/login', loginRequest());
    expect(res.status).toBe(500);
  });
});
