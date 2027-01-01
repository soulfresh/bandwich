import {
  buildMigrationInvocation,
  buildQueriesInvocations,
  buildRoutesInvocation,
  buildTypesInvocations,
} from './generate.ts';

describe('buildMigrationInvocation', () => {
  test('runs dbmate new through Compose with the given name', () => {
    expect(buildMigrationInvocation('create_users')).toEqual({
      command: 'docker',
      args: ['compose', 'run', '--rm', 'dbmate', 'new', 'create_users'],
    });
  });

  test.each(['CreateUsers', 'create-users', 'create users', '1_users', ''])(
    'rejects a name that is not snake_case: %j',
    (name) => {
      expect(() => buildMigrationInvocation(name)).toThrow(/snake_case/);
    },
  );
});

describe('buildTypesInvocations', () => {
  test('starts postgres then runs Kanel in the types package', () => {
    expect(buildTypesInvocations()).toEqual([
      { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/types', 'generate'] },
    ]);
  });
});

describe('buildQueriesInvocations', () => {
  const START = { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] };

  test('starts postgres then runs PgTyped in the db package', () => {
    expect(buildQueriesInvocations({})).toEqual([
      START,
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'generate'] },
    ]);
  });

  test('passes --watch to PgTyped', () => {
    expect(buildQueriesInvocations({ watch: true })).toEqual([
      START,
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'generate', '--watch'] },
    ]);
  });
});

describe('buildRoutesInvocation', () => {
  test('builds the API client, and through Turbo the API it takes its types from', () => {
    expect(buildRoutesInvocation()).toEqual({
      command: 'pnpm',
      args: ['turbo', 'run', 'build', '--filter=@bandwich/api-client', '--output-logs=errors-only'],
    });
  });
});
