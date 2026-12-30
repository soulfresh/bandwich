import {
  defaultUserCount,
  loadNamedUsers,
  planUsers,
  type SeedUser,
  type UserBuilder,
} from './plan-users.ts';

const PATH = '/repo/packages/db/seed/users.local.ts';

/** A stand-in factory: fills email from a counter so built users are distinguishable. */
function fakeFactory(): UserBuilder {
  let n = 0;
  return {
    build: (params: SeedUser = {}) => ({
      first_name: 'Gen',
      last_name: 'Erated',
      email: `gen.${++n}@example.com`,
      auth_id: 'generated',
      ...params,
    }),
  };
}

const plan = (
  over: Partial<Parameters<typeof planUsers>[0]> & { count: number },
): ReturnType<typeof planUsers> =>
  planUsers({
    named: [],
    combinations: [],
    factory: fakeFactory(),
    filler: () => ({}),
    ...over,
  });

describe('defaultUserCount', () => {
  test('is every named user and every null combination', () => {
    expect(defaultUserCount({ named: 3, combinations: 8, minUsers: 5 })).toBe(11);
  });

  test('is at least the minimum, so there is random filler', () => {
    expect(defaultUserCount({ named: 2, combinations: 4, minUsers: 20 })).toBe(20);
  });
});

describe('planUsers', () => {
  test('named users first, then one per null combination, then filler to the count', () => {
    const { users, counts, dropped } = plan({
      named: [{ email: 'me@example.com' }],
      combinations: [{}, { last_name: null }],
      filler: () => ({ auth_id: null }),
      count: 5,
    });
    expect(users.map((u) => u.email)).toEqual([
      'me@example.com',
      'gen.2@example.com',
      'gen.3@example.com',
      'gen.4@example.com',
      'gen.5@example.com',
    ]);
    expect(users[2]?.last_name).toBeNull();
    expect(users.slice(3).map((u) => u.auth_id)).toEqual([null, null]);
    expect(counts).toEqual({ named: 1, combinations: 2, generated: 2 });
    expect(dropped).toEqual({ named: 0, combinations: 0 });
  });

  test('a count below named + combinations drops combinations before named users', () => {
    const { users, counts, dropped } = plan({
      named: [{ first_name: 'A' }, { first_name: 'B' }],
      combinations: [{}, { last_name: null }, { auth_id: null }],
      count: 3,
    });
    expect(users.map((u) => u.first_name)).toEqual(['A', 'B', 'Gen']);
    expect(counts).toEqual({ named: 2, combinations: 1, generated: 0 });
    expect(dropped).toEqual({ named: 0, combinations: 2 });
  });

  test('a count below the named users truncates them and drops every combination', () => {
    const { users, dropped } = plan({
      named: [{ first_name: 'A' }, { first_name: 'B' }, { first_name: 'C' }],
      combinations: [{}],
      count: 2,
    });
    expect(users.map((u) => u.first_name)).toEqual(['A', 'B']);
    expect(dropped).toEqual({ named: 1, combinations: 1 });
  });

  test('keeps fields set to null, such as an invited user without an auth id', () => {
    expect(plan({ named: [{ auth_id: null }], count: 1 }).users[0]?.auth_id).toBeNull();
  });

  test('leaves providers out of the rows to insert', () => {
    const { users } = plan({ named: [{ auth_id: 'sam', providers: ['apple'] }], count: 1 });
    expect(users[0]?.auth_id).toBe('sam');
    expect(users[0]).not.toHaveProperty('providers');
  });

  test('asks the filler for fresh overrides for every generated user', () => {
    let calls = 0;
    plan({
      filler: () => {
        calls++;
        return {};
      },
      count: 4,
    });
    expect(calls).toBe(4);
  });
});

describe('loadNamedUsers', () => {
  const notFound = (path: string) =>
    Object.assign(new Error(`Cannot find module '${path}' imported from /x`), {
      code: 'ERR_MODULE_NOT_FOUND',
    });

  test('returns the users export', async () => {
    const users = [{ first_name: 'Sam' }];
    await expect(loadNamedUsers(async () => ({ users }), PATH)).resolves.toEqual(users);
  });

  test('a missing local file means no named users', async () => {
    await expect(loadNamedUsers(() => Promise.reject(notFound(PATH)), PATH)).resolves.toEqual([]);
  });

  test('rethrows when the local file imports something that is missing', async () => {
    const err = notFound('/repo/packages/db/seed/typo.ts');
    await expect(loadNamedUsers(() => Promise.reject(err), PATH)).rejects.toBe(err);
  });

  test('rethrows other errors from the local file', async () => {
    const err = new SyntaxError('Unexpected token');
    await expect(loadNamedUsers(() => Promise.reject(err), PATH)).rejects.toBe(err);
  });

  test('rejects a file without a users array', async () => {
    await expect(loadNamedUsers(async () => ({ default: [] }), PATH)).rejects.toThrow(
      /must export `users`/,
    );
  });

  test.each([
    ['no auth_id', { email: 'sam@example.com', providers: ['google'] }],
    ['a null auth_id', { email: 'sam@example.com', auth_id: null, providers: ['google'] }],
  ])('rejects providers on a user with %s', async (_, user) => {
    await expect(loadNamedUsers(async () => ({ users: [user] }), PATH)).rejects.toThrow(
      /sam@example\.com.*needs an auth_id/,
    );
  });

  test('rejects an unknown provider', async () => {
    const users = [{ auth_id: 'sam', providers: ['gogle'] }];
    await expect(loadNamedUsers(async () => ({ users }), PATH)).rejects.toThrow(/gogle/);
  });
});
