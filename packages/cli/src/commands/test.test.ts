import { buildQueryTestInvocations, buildTestInvocation } from './test.ts';

describe('buildTestInvocation', () => {
  test('no package runs the whole Turbo test task', () => {
    expect(buildTestInvocation(undefined, [], {})).toEqual({
      command: 'pnpm',
      args: ['test'],
    });
  });

  test('a package other than db runs that workspace test script', () => {
    expect(buildTestInvocation('api', ['--watch'], {})).toEqual({
      command: 'pnpm',
      args: ['--filter', '@bandwich/api', 'test', '--watch'],
    });
  });

  describe('db', () => {
    /** What reaches the pgTAP runner, after the suite name and script path. */
    const pgProveArgs = (rest: string[]) => buildTestInvocation('db', rest, {}).args.slice(2);

    test('runs the pgTAP runner verbosely by default', () => {
      expect(buildTestInvocation('db', [], {})).toEqual({
        command: 'packages/db/scripts/with-test-db.sh',
        args: ['pgtap', 'packages/db/scripts/test-pgtap.sh', '--verbose'],
      });
    });

    test('--quiet drops --verbose', () => {
      expect(buildTestInvocation('db', [], { quiet: true })).toEqual({
        command: 'packages/db/scripts/with-test-db.sh',
        args: ['pgtap', 'packages/db/scripts/test-pgtap.sh'],
      });
    });

    test('bare names map to /tests/<name>.sql', () => {
      expect(pgProveArgs(['roles', 'isolation.sql'])).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '/tests/isolation.sql',
      ]);
    });

    test('--match is forwarded as one token and anchored to test functions', () => {
      expect(pgProveArgs(['roles', '--match', 'readonly'])).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '--match=^test.*(readonly)',
      ]);
      expect(pgProveArgs(['-x', 'owner|migrator', 'roles'])).toEqual([
        '--verbose',
        '--match=^test.*(owner|migrator)',
        '/tests/roles.sql',
      ]);
      expect(pgProveArgs(['--match=^test_roles'])).toEqual(['--verbose', '--match=^test_roles']);
      expect(pgProveArgs(['--match=readonly'])).toEqual(['--verbose', '--match=^test.*(readonly)']);
    });

    test('paths and pg_prove options pass through untouched', () => {
      expect(pgProveArgs(['/tests/roles.sql', '--timer'])).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '--timer',
      ]);
    });
  });
});

describe('buildQueryTestInvocations', () => {
  test('builds what the tests import, then passes arguments through to Jest', () => {
    expect(buildQueryTestInvocations(['users', '--watch'])).toEqual([
      {
        command: 'pnpm',
        args: ['turbo', 'run', 'build', '--filter=@bandwich/db^...', '--output-logs=errors-only'],
      },
      {
        command: 'pnpm',
        args: ['--filter', '@bandwich/db', 'test:queries', 'users', '--watch'],
      },
    ]);
  });
});
