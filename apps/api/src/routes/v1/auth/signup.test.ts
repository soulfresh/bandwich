import type { SignupRequest } from '@bandwich/api-schemas';
import { createApp } from '../../../app.js';
import { authHeaders } from '../../../testing/auth.js';
import { fakePool } from '../../../testing/fake-pool.js';

jest.mock('../../../firebase.js');

function signupRequest(headers: Record<string, string> = {}) {
  const body: SignupRequest = {};
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

/** The real app, so these also cover how the route is listed and mounted. */
const buildApp = () => createApp(fakePool().pool);

describe('POST /v1/auth/signup', () => {
  test('is served by the API', async () => {
    // Every path under a version answers 401 without a token, listed or not.
    const res = await buildApp().request('/openapi.json');
    const { paths } = (await res.json()) as { paths: Record<string, object> };
    expect(paths['/v1/auth/signup']).toHaveProperty('post');
  });

  test('returns 401 without a token', async () => {
    const res = await buildApp().request('/v1/auth/signup', signupRequest());
    expect(res.status).toBe(401);
  });

  // Not implemented yet. This turns red once it is: then remove `.failing`.
  test.failing('returns 201 with a valid token', async () => {
    const res = await buildApp().request('/v1/auth/signup', signupRequest(authHeaders()));
    expect(res.status).toBe(201);
  });
});
