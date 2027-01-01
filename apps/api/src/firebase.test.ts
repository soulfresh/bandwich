import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import type { ClientRequest, IncomingMessage, RequestOptions } from 'node:http';
import https from 'node:https';
import { PassThrough } from 'node:stream';
import { authTokenFactory } from '@bandwich/fixtures';
import { verifyIdToken } from './firebase.js';

/**
 * Runs the real Admin SDK, so its checks on a token's project, issuer, expiry
 * and signature all apply. Only the download of Google's public signing keys
 * is faked: it returns this file's key, so tokens signed here are "Google's".
 * Other tests use `__mocks__/firebase.ts` instead.
 */
const PROJECT_ID = 'demo-test';
const KEY_ID = 'key-1';
const KEYS_URL = 'www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const googleKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });

const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');

/** A signed ID token that is valid for PROJECT_ID unless `claims` or `key` say otherwise. */
function signToken(
  claims: Parameters<typeof authTokenFactory.build>[0] = {},
  key: KeyObject = googleKeys.privateKey,
) {
  const header = { alg: 'RS256', kid: KEY_ID, typ: 'JWT' };
  const token = authTokenFactory.build({
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    ...claims,
  });
  // Google's tokens have no `uid`: the SDK sets it from `sub`. JSON drops undefined.
  const unsigned = `${encode(header)}.${encode({ ...token, uid: undefined })}`;
  return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url')}`;
}

/** Answers the SDK's key download and refuses any other request. */
function fakeRequest(options: RequestOptions, onResponse: (res: IncomingMessage) => void) {
  const url = `${options.host ?? options.hostname}${options.path}`;
  if (url !== KEYS_URL) throw new Error(`Unexpected request to ${url}`);

  const body = { [KEY_ID]: googleKeys.publicKey.export({ type: 'spki', format: 'pem' }) };
  const res = Object.assign(new PassThrough(), {
    statusCode: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
  });
  setImmediate(() => {
    onResponse(res as unknown as IncomingMessage);
    res.end(JSON.stringify(body));
  });
  return new PassThrough() as unknown as ClientRequest;
}

describe('verifyIdToken', () => {
  beforeAll(() => {
    const env: NodeJS.ProcessEnv = { ...process.env, FIREBASE_PROJECT_ID: PROJECT_ID };
    // With an emulator host set, the SDK accepts unsigned tokens.
    delete env.FIREBASE_AUTH_EMULATOR_HOST;
    jest.replaceProperty(process, 'env', env);
    jest.spyOn(https, 'request').mockImplementation(fakeRequest as typeof https.request);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it('should return the decoded token if it is valid for our project.', async () => {
    const token = await verifyIdToken(signToken({ uid: 'auth-1', email: 'a@example.com' }));

    expect(token).toMatchObject({ uid: 'auth-1', email: 'a@example.com', aud: PROJECT_ID });
  });

  it('should reject a token issued for another project.', async () => {
    await expect(verifyIdToken(signToken({ aud: 'other-project' }))).rejects.toThrow(
      /incorrect "aud"/,
    );
  });

  it('should reject a token from another issuer.', async () => {
    await expect(verifyIdToken(signToken({ iss: 'https://example.com' }))).rejects.toThrow(
      /incorrect "iss"/,
    );
  });

  it('should reject an expired token.', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;

    await expect(verifyIdToken(signToken({ exp: past }))).rejects.toMatchObject({
      code: 'auth/id-token-expired',
    });
  });

  it('should reject a token that was not signed by Google.', async () => {
    await expect(verifyIdToken(signToken({}, otherKeys.privateKey))).rejects.toThrow(
      /invalid signature/,
    );
  });
});
