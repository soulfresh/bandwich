import { createApp } from '../../../app.js';
import { fakePool, type FakeReply } from '../../../testing/fake-pool.js';

/** POST to the route on an app backed by a fake pool; returns the response and the pool. */
async function post(body: unknown, replies: Record<string, FakeReply> = {}) {
  const db = fakePool(replies);
  const res = await createApp(db.pool).request('/v1/auth/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { res, db };
}

describe('POST /v1/auth/session', () => {
  // Specified behaviour. Marked failing until the handler verifies the token.
  // When this starts passing, remove `.failing` so the suite enforces it.
  test.failing('returns the caller userId for a valid Firebase ID token', async () => {
    const { res } = await post({ idToken: 'valid-token' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: expect.any(String) });
  });

  // Scaffold: the handler returns a fixed status from inside a transaction
  // until the lookup query is written. Update this when it is.
  test('scaffold responds 200 with the status from a committed transaction', async () => {
    const { res, db } = await post({ idToken: 'anything' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'new' });
    expect(db.statements[0]).toBe('BEGIN');
    expect(db.statements.at(-1)).toBe('COMMIT');
    expect(db.release).toHaveBeenCalledTimes(1);
  });

  test('a database failure returns 500 with the generic error envelope', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { res } = await post(
      { idToken: 'anything' },
      { BEGIN: new Error('relation "secret_table" does not exist') },
    );
    expect(res.status).toBe(500);
    // The Postgres message stays in the server log and never reaches the client.
    expect(await res.json()).toEqual({
      error: { code: 'internal_error', message: 'Internal Server Error' },
    });
    consoleError.mockRestore();
  });

  test('malformed body returns 400 with the error envelope without touching the database', async () => {
    const { res, db } = await post({});
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: { code: string; message: string } };
    expect(json.error.code).toBe('bad_request');
    expect(json.error.message).toContain('idToken');
    expect(db.connect).not.toHaveBeenCalled();
  });
});
