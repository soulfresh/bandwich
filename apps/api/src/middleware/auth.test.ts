import { authTokenFactory } from '@bandwich/fixtures';
import { verifyIdToken } from '../firebase.js';
import { Hono } from 'hono';
import { authHeaders, VALID_TOKEN } from '../testing/auth.js';
import { createAuthMiddleware, type AuthEnv } from './auth.js';
import { onError } from '../errors.js';
import { logger } from '../logger.js';

jest.mock('../firebase.js');

/** An app whose only route reports the identity the middleware left on the context. */
function buildApp() {
  const app = new Hono<AuthEnv>();
  app.onError(onError);
  // Never queried here, so it never opens a connection.
  app.use('*', createAuthMiddleware());
  app.get('/', (c) => c.json({ identity: c.var.identity }));
  app.get('/teapot', (c) => c.text('short and stout', 418, { 'x-probe': 'kept' }));
  return app;
}

/** The error envelope with this code and any message. */
const errorWithCode = (code: string) => ({ error: { code, message: expect.any(String) } });

describe('createAuthMiddleware', () => {
  test('sets the user identity on the context before the handler runs', async () => {
    const token = authTokenFactory.build({ uid: 'auth-1' });
    jest.mocked(verifyIdToken).mockResolvedValueOnce(token);

    const res = await buildApp().request('/', {
      headers: authHeaders(),
    });

    expect(res.status).toBe(200);

    expect(await res.json()).toEqual({
      identity: token,
    });
  });

  test('passes the handler response through unchanged', async () => {
    const res = await buildApp().request('/teapot', {
      headers: authHeaders(),
    });
    expect(res.status).toBe(418);
    expect(res.headers.get('x-probe')).toBe('kept');
    expect(await res.text()).toBe('short and stout');
  });

  it('returns a 401 if the authorization header is missing.', async () => {
    const res = await buildApp().request('/');

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('auth_header_missing'));
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('returns a 401 if the authorization header does not start with the Bearer scheme.', async () => {
    // A token that would be accepted, so only the scheme can be at fault.
    const res = await buildApp().request('/', {
      headers: { authorization: `Basic ${VALID_TOKEN}` },
    });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('bearer_token_missing'));
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('returns a 401 if the authorization header does not include the token data.', async () => {
    const res = await buildApp().request('/', { headers: { authorization: 'Bearer' } });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('bearer_token_missing'));
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('returns a 401 if the auth token verification fails.', async () => {
    const res = await buildApp().request('/', { headers: authHeaders('not-a-token') });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('invalid_or_expired_token'));
    expect(verifyIdToken).toHaveBeenCalledWith('not-a-token');
  });

  it('logs one info line for a rejected token, without the token.', async () => {
    const info = jest.spyOn(logger, 'info').mockImplementation(() => {});
    const token = 'not-a-token';

    await buildApp().request('/', { headers: authHeaders(token) });

    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(info.mock.calls)).not.toContain(token);
    info.mockRestore();
  });

  it('returns a 401, not a 503, for a payload the SDK could not parse, and logs none of it.', async () => {
    const info = jest.spyOn(logger, 'info').mockImplementation(() => {});
    const error = jest.spyOn(logger, 'error').mockImplementation(() => {});
    const payload = Buffer.from('SECRETPAYLOAD').toString('base64url');
    const token = `eyJ0eXAiOiJKV1QifQ.${payload}.c2ln`;
    jest
      .mocked(verifyIdToken)
      .mockRejectedValueOnce(
        new SyntaxError('Unexpected token \'S\', "SECRETPAYLOAD" is not valid JSON'),
      );

    const res = await buildApp().request('/', { headers: authHeaders(token) });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('invalid_or_expired_token'));
    expect(info).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    const logged = JSON.stringify([...info.mock.calls, ...error.mock.calls]);
    expect(logged).not.toContain('SECRETPAYLOAD');
    expect(logged).not.toContain(token);
    info.mockRestore();
    error.mockRestore();
  });

  it('returns a 401 if the auth token verification does not return a uid.', async () => {
    jest.mocked(verifyIdToken).mockResolvedValueOnce(authTokenFactory.build({ uid: '' }));

    const res = await buildApp().request('/', { headers: authHeaders() });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(errorWithCode('invalid_or_expired_token'));
  });

  it('returns a 503 and logs the cause if the token could not be checked.', async () => {
    const logged = jest.spyOn(logger, 'error').mockImplementation(() => {});
    const cause = new Error('Error fetching public keys');
    jest.mocked(verifyIdToken).mockRejectedValueOnce(cause);

    const res = await buildApp().request('/', { headers: authHeaders() });

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toEqual(errorWithCode('auth_unavailable'));
    expect(JSON.stringify(body)).not.toContain(cause.message);
    expect(logged).toHaveBeenCalledWith('Request failed', expect.objectContaining({ cause }));
    logged.mockRestore();
  });
});
