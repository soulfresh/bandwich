import { red } from './colors.js';
import { sanitize } from './sanitize.js';

describe('secrets', () => {
  test.each([
    'password',
    'newPassword',
    'PGPASSWORD',
    'idToken',
    'oauthIdToken',
    'oauthAccessToken',
    'pendingToken',
    'bearerToken',
    'clientSecret',
    'Set-Cookie',
    'sessionCookie',
    'x-api-key',
    'Authorization',
    'private_key',
    'connectionString',
    'jwt',
    'signedUrl',
  ])('masks %s at any depth', (key) => {
    expect(sanitize({ list: [{ [key]: 'hunter2' }] })).toEqual({
      list: [{ [key]: '[redacted]' }],
    });
  });

  test('keeps other fields, including ones that only contain a secret name', () => {
    const value = {
      email: 'a@example.com',
      detail: 'kept',
      tokenCount: 3,
      passwordChangedAt: 'today',
      cookieBanner: 'shown',
      url: '/songs',
    };
    expect(sanitize(value)).toEqual(value);
  });
});

describe('errors', () => {
  test('keeps only the chosen fields of a database error, and names the rest', () => {
    const error = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'songs_title_key',
      table: 'songs',
      detail: 'Key (title)=(Secret Song) already exists.',
      column: undefined,
      client: { host: 'db.internal' },
    });

    expect(sanitize(error)).toEqual({
      name: 'Error',
      message: 'duplicate key',
      stack: expect.stringContaining('duplicate key'),
      code: '23505',
      constraint: 'songs_title_key',
      table: 'songs',
      omitted: ['detail', 'client'],
    });
  });

  test('drops the tokens Firebase attaches to a sign-in error', () => {
    const error = Object.assign(new Error('sign-in failed'), {
      code: 'auth/internal-error',
      customData: { _tokenResponse: { refreshToken: 'r3fresh' } },
    });
    expect(JSON.stringify(sanitize({ error }))).not.toContain('r3fresh');
  });

  test('reduces causes and the errors in an AggregateError the same way', () => {
    const inner = Object.assign(new Error('inner'), { code: 'E1', detail: 'Secret Song' });
    const outer = new AggregateError([inner], 'both failed', { cause: inner });

    const reduced = {
      name: 'Error',
      message: 'inner',
      code: 'E1',
      stack: expect.any(String),
      omitted: ['detail'],
    };
    expect(sanitize(outer)).toEqual({
      name: 'AggregateError',
      message: 'both failed',
      stack: expect.any(String),
      cause: reduced,
      errors: [reduced],
    });
  });
});

describe('objects with no fields of their own', () => {
  class Vault {
    #code = 1234;
    open = () => this.#code;
  }
  class Sealed {
    #code = 1234;
    get code() {
      return this.#code;
    }
  }

  test.each([
    ['[Headers]', new Headers({ authorization: 'hunter2' })],
    ['[Request]', new Request('http://localhost/?key=hunter2')],
    ['[Response]', new Response('hunter2')],
    ['[URLSearchParams]', new URLSearchParams('key=hunter2')],
    ['[RegExp]', /hunter2/],
    ['[Sealed]', new Sealed()],
    ['[ArrayBuffer]', new ArrayBuffer(6)],
  ])('shows the class name in %s', (expected, value) => {
    expect(sanitize({ value })).toEqual({ value: expected });
  });

  test('still shows the fields of a class instance that has some', () => {
    expect(sanitize(new Vault())).toEqual({ open: '[Function open]' });
  });

  test('keeps empty plain objects as they are', () => {
    const value = { plain: {}, bare: Object.create(null), child: Object.create({}), list: [] };
    expect(sanitize(value)).toEqual({ plain: {}, bare: {}, child: {}, list: [] });
  });

  test('shows the size of binary data, never its contents', () => {
    const value = { bytes: new Uint8Array(6), view: new DataView(new ArrayBuffer(2)) };
    expect(sanitize(value)).toEqual({ bytes: '[Uint8Array 6 bytes]', view: '[DataView 2 bytes]' });
  });

  test('survives odd prototypes', () => {
    const throwing = Object.create({
      get constructor() {
        throw new Error('no');
      },
    });
    const nameless = Object.create(Object.create(null));
    const oddName = Object.create({
      constructor: Object.defineProperty(() => {}, 'name', { value: Object.create(null) }),
    });
    expect(sanitize([throwing, nameless, oddName])).toEqual(['[Object]', '[Object]', '[Object]']);
  });
});

describe('awkward values', () => {
  test('handles circular objects without marking repeated ones', () => {
    const shared = { id: 1 };
    const value: Record<string, unknown> = { first: shared, second: shared };
    value.self = value;
    expect(sanitize(value)).toEqual({ first: shared, second: shared, self: '[Circular]' });
  });

  test('turns values JSON cannot hold into text', () => {
    const value = { big: 1n, at: new Date(0), map: new Map([['a', 1]]), styled: red('stop') };
    expect(sanitize(value)).toEqual({
      big: '1n',
      at: '1970-01-01T00:00:00.000Z',
      map: { a: 1 },
      styled: 'stop',
    });
  });

  test('survives a getter that throws', () => {
    const value = {
      get broken(): string {
        throw new Error('no');
      },
    };
    expect(sanitize(value)).toEqual({ broken: '[Threw]' });
  });

  test('keeps the rest of an error whose message cannot be read', () => {
    const error = Object.defineProperty(new Error('lost'), 'message', {
      get() {
        throw new Error('no');
      },
    });
    expect(sanitize(Object.assign(error, { code: 'E1' }))).toEqual({
      name: 'Error',
      message: '[Threw]',
      stack: expect.any(String),
      code: 'E1',
    });
  });

  test('shows the errors of an AggregateError even when they are not a list', () => {
    const error = Object.assign(new AggregateError([], 'both failed'), { errors: 'none' });
    expect(sanitize(error)).toMatchObject({ message: 'both failed', errors: ['none'] });
  });

  test('keeps the entries of a map with a key that has no text', () => {
    const map = new Map<unknown, unknown>([
      [Object.create(null), 1],
      ['a', 2],
    ]);
    expect(sanitize(map)).toEqual({ '[Unprintable]': 1, a: 2 });
  });

  test('replaces only the value that cannot be copied', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    expect(sanitize({ proxy, id: 7 })).toEqual({ proxy: '[Threw]', id: 7 });
  });

  test('stops at a limited depth', () => {
    let value: unknown = 'bottom';
    for (let i = 0; i < 20; i++) value = { value };
    expect(JSON.stringify(sanitize(value))).toContain('[Object]');
  });
});
