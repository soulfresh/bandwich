import { ApiError } from './errors.js';
import { createApiClient } from './client.js';

function fakeFetch(status: number, body: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
}

describe('createApiClient', () => {
  test('health() parses a valid response', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fakeFetch(200, { status: 'ok' }),
    });
    await expect(client.health()).resolves.toEqual({ status: 'ok' });
  });

  test('health() throws ApiError on schema-invalid 200', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fakeFetch(200, { status: 'weird' }),
    });
    await expect(client.health()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'invalid_response',
      status: 200,
    });
  });

  test('non-2xx with error envelope becomes ApiError with server code', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fakeFetch(501, { error: { code: 'not_implemented', message: 'later' } }),
    });
    await expect(client.postAuthSession('tok')).rejects.toMatchObject({
      status: 501,
      code: 'not_implemented',
      message: 'later',
    });
  });

  test('non-2xx without envelope becomes ApiError with http_error code', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      fetch: fakeFetch(502, 'bad gateway'),
    });
    await expect(client.health()).rejects.toMatchObject({ status: 502, code: 'http_error' });
  });

  test('sends bearer token from getToken and JSON body', async () => {
    const userId = crypto.randomUUID();
    const calls: Array<{ url: string; init: RequestInit }> = [];

    const spy: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });

      return new Response(JSON.stringify({ userId, status: 'found' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const client = createApiClient({
      baseUrl: 'http://api.test/',
      fetch: spy,
      getToken: async () => 'T',
    });

    await expect(client.postAuthSession('idtok')).resolves.toEqual({ userId, status: 'found' });

    expect(calls[0]?.url).toBe('http://api.test/auth/session');

    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get('authorization')).toBe('Bearer T');
    expect(headers.get('content-type')).toBe('application/json');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.body).toBe(JSON.stringify({ idToken: 'idtok' }));
  });

  test('ApiError is an Error', () => {
    const e = new ApiError(400, 'bad_request', 'nope');
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('ApiError');
  });
});
