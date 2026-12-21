import { loadNamedUsers, planUsers, type SeedUser, type UserBuilder } from './named-users.ts';

const PATH = '/repo/packages/db/seed/users.local.ts';

/** A stand-in factory: fills email from a counter so built users are distinguishable. */
function fakeFactory(): UserBuilder {
  let n = 0;
  const make = (params: SeedUser = {}) => ({
    first_name: 'Gen',
    last_name: 'Erated',
    email: `gen.${++n}@example.com`,
    auth_id: 'generated',
    ...params,
  });
  return {
    build: make,
    buildList: (count) => Array.from({ length: count }, () => make()),
  };
}

describe('planUsers', () => {
  test('named users come first, in order, then generated users fill the count', () => {
    const named = [{ email: 'me@example.com' }, { first_name: 'Sam' }];
    const { users, generated, dropped } = planUsers(named, 4, fakeFactory());
    expect(users.map((u) => u.email)).toEqual([
      'me@example.com',
      'gen.2@example.com',
      'gen.3@example.com',
      'gen.4@example.com',
    ]);
    expect(users[1]?.first_name).toBe('Sam');
    expect(generated).toBe(2);
    expect(dropped).toBe(0);
  });

  test('keeps fields set to null, such as an invited user without an auth id', () => {
    const { users } = planUsers([{ auth_id: null }], 1, fakeFactory());
    expect(users[0]?.auth_id).toBeNull();
  });

  test('the count includes named users: exactly as many named as the count generates none', () => {
    const { users } = planUsers([{ first_name: 'A' }, { first_name: 'B' }], 2, fakeFactory());
    expect(users.map((u) => u.first_name)).toEqual(['A', 'B']);
  });

  test('truncates the named list when it is longer than the count', () => {
    const named = [{ first_name: 'A' }, { first_name: 'B' }, { first_name: 'C' }];
    const { users, dropped } = planUsers(named, 2, fakeFactory());
    expect(users.map((u) => u.first_name)).toEqual(['A', 'B']);
    expect(dropped).toBe(1);
  });

  test('with no named users, every user is generated', () => {
    expect(planUsers([], 3, fakeFactory()).users).toHaveLength(3);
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
});
