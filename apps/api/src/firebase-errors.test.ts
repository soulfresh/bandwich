import type { ClientRequest, IncomingMessage, RequestOptions } from 'node:http';
import https from 'node:https';
import { generateKeyPairSync } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { verifyIdToken } from './firebase.js';
import { hasUnreadablePayload, isInvalidTokenError } from './firebase-errors.js';

/**
 * Runs the real Admin SDK with a failing download of Google's public keys. It
 * reports those failures with the code of a malformed token, so these tests
 * fail if an upgrade changes the messages that tell them apart.
 */
const PROJECT_ID = 'demo-test';

const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');

/** A token that is valid until its signature is checked, which needs the keys. */
function unverifiableToken(kid = 'key-1', signature = 'c2lnbmF0dXJl') {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    sub: 'auth-1',
    auth_time: now - 60,
    iat: now - 60,
    exp: now + 3600,
  };
  return `${encode({ alg: 'RS256', kid, typ: 'JWT' })}.${encode(claims)}.${signature}`;
}

function answerWithServerError(_: RequestOptions, onResponse: (res: IncomingMessage) => void) {
  const res = Object.assign(new PassThrough(), { statusCode: 500, headers: {} });
  setImmediate(() => {
    onResponse(res as unknown as IncomingMessage);
    res.end('Internal error');
  });
  return new PassThrough() as unknown as ClientRequest;
}

/** Google answers with the keys, as `{ kid: public key }`. */
function answerWithKeys(keys: Record<string, string>) {
  return (_: RequestOptions, onResponse: (res: IncomingMessage) => void) => {
    const res = Object.assign(new PassThrough(), {
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
    });
    setImmediate(() => {
      onResponse(res as unknown as IncomingMessage);
      res.end(JSON.stringify(keys));
    });
    return new PassThrough() as unknown as ClientRequest;
  };
}

/** A token with a payload that is not a JSON object, for a header that says it is a JWT. */
const withPayload = (payload: string) =>
  `${encode({ alg: 'RS256', kid: 'key-1', typ: 'JWT' })}.${Buffer.from(payload).toString('base64url')}.c2ln`;

function failToConnect() {
  const req = new PassThrough();
  setImmediate(() => {
    req.emit('error', Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }));
  });
  return req as unknown as ClientRequest;
}

describe('isInvalidTokenError', () => {
  beforeAll(() => {
    const env: NodeJS.ProcessEnv = { ...process.env, FIREBASE_PROJECT_ID: PROJECT_ID };
    // With an emulator host set, the SDK does not download the keys.
    delete env.FIREBASE_AUTH_EMULATOR_HOST;
    jest.replaceProperty(process, 'env', env);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  /** What the real `verifyIdToken` rejects with. */
  const failure = (token: string) =>
    verifyIdToken(token).then(
      () => Promise.reject(new Error('The token was accepted')),
      (error: unknown) => error,
    );

  test.each([
    { name: 'answers with an error', request: answerWithServerError },
    { name: 'cannot be reached', request: failToConnect },
  ])('is false when Google $name', async ({ request }) => {
    const requested = jest
      .spyOn(https, 'request')
      .mockImplementation(request as typeof https.request);
    const error = await failure(unverifiableToken());
    expect(requested).toHaveBeenCalled();
    expect(error).toMatchObject({ code: 'auth/argument-error' });
    expect(isInvalidTokenError(error)).toBe(false);
  });

  test('is true for a wrong signature and for an unknown key id', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    jest.spyOn(https, 'request').mockImplementation(answerWithKeys({ 'key-1': pem }) as never);

    const wrongSignature = await failure(unverifiableToken('key-1'));
    expect(wrongSignature).toMatchObject({ code: 'auth/argument-error' });
    expect(isInvalidTokenError(wrongSignature)).toBe(true);

    const unknownKey = await failure(unverifiableToken('other-key'));
    expect(isInvalidTokenError(unknownKey)).toBe(true);
  });

  test('is true for a malformed token', async () => {
    expect(isInvalidTokenError(await failure('not-a-token'))).toBe(true);
  });

  test.each(['auth/id-token-expired', 'auth/user-disabled', 'auth/user-not-found'])(
    'is true for %s',
    (code) => {
      expect(isInvalidTokenError(Object.assign(new Error('rejected'), { code }))).toBe(true);
    },
  );

  test.each([new Error('unexpected'), { code: 'app/network-error' }, undefined, 'text'])(
    'is false for anything else (%p)',
    (error) => {
      expect(isInvalidTokenError(error)).toBe(false);
    },
  );

  describe('hasUnreadablePayload', () => {
    test.each([
      { name: 'not JSON', payload: 'SECRETPAYLOAD' },
      { name: 'null', payload: 'null' },
    ])(
      'identifies a token whose payload is $name, which the SDK rejects without a code',
      async ({ payload }) => {
        const token = withPayload(payload);
        const error = await failure(token);
        expect(isInvalidTokenError(error)).toBe(false);
        expect(hasUnreadablePayload(token)).toBe(true);
      },
    );

    test('is false for a readable payload, whatever the signature', () => {
      expect(hasUnreadablePayload(unverifiableToken())).toBe(false);
    });

    test('is false when the token does not have three parts', () => {
      expect(hasUnreadablePayload('not-a-token')).toBe(false);
      expect(hasUnreadablePayload('a.b.c.d')).toBe(false);
    });
  });
});
