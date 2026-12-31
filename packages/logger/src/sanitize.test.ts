import { red } from './colors.js';
import { sanitize } from './sanitize.js';

describe('secrets', () => {
  test.each(['password', 'idToken', 'Authorization', 'Set-Cookie', 'private_key'])(
    'masks %s at any depth',
    (key) => {
      expect(sanitize({ list: [{ [key]: 'hunter2' }] })).toEqual({
        list: [{ [key]: '[redacted]' }],
      });
    },
  );

  test('keeps other fields, including ones that only contain a secret name', () => {
    const value = { email: 'a@example.com', detail: 'kept', tokenCount: 3 };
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

  test('stops at a limited depth', () => {
    let value: unknown = 'bottom';
    for (let i = 0; i < 20; i++) value = { value };
    expect(JSON.stringify(sanitize(value))).toContain('[Object]');
  });
});
