import { buildTestInvocation } from './test.ts';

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
    test('runs the pgTAP runner verbosely by default', () => {
      expect(buildTestInvocation('db', [], {})).toEqual({
        command: 'packages/db/scripts/test.sh',
        args: ['--verbose'],
      });
    });

    test('--quiet drops --verbose', () => {
      expect(buildTestInvocation('db', [], { quiet: true })).toEqual({
        command: 'packages/db/scripts/test.sh',
        args: [],
      });
    });

    test('bare names map to /tests/<name>.sql', () => {
      expect(buildTestInvocation('db', ['roles', 'isolation.sql'], {}).args).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '/tests/isolation.sql',
      ]);
    });

    test('--match is forwarded as one token and anchored to test functions', () => {
      expect(buildTestInvocation('db', ['roles', '--match', 'readonly'], {}).args).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '--match=^test.*(readonly)',
      ]);
      expect(buildTestInvocation('db', ['-x', 'owner|migrator', 'roles'], {}).args).toEqual([
        '--verbose',
        '--match=^test.*(owner|migrator)',
        '/tests/roles.sql',
      ]);
      expect(buildTestInvocation('db', ['--match=^test_roles'], {}).args).toEqual([
        '--verbose',
        '--match=^test_roles',
      ]);
      expect(buildTestInvocation('db', ['--match=readonly'], {}).args).toEqual([
        '--verbose',
        '--match=^test.*(readonly)',
      ]);
    });

    test('paths and pg_prove options pass through untouched', () => {
      expect(buildTestInvocation('db', ['/tests/roles.sql', '--timer'], {}).args).toEqual([
        '--verbose',
        '/tests/roles.sql',
        '--timer',
      ]);
    });
  });
});
