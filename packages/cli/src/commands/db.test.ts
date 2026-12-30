import {
  buildDbInvocations,
  buildPsqlInvocations,
  buildResetInvocations,
  buildSeedInvocations,
} from './db.ts';

const START = { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] };
const AUTH = { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'firebase-auth'] };
const SYNC_AUTH = { command: 'pnpm', args: ['--filter', '@bandwich/db', 'sync-auth'] };
const TYPES = { command: 'pnpm', args: ['--filter', '@bandwich/types', 'generate'] };
const QUERIES = { command: 'pnpm', args: ['--filter', '@bandwich/db', 'generate'] };

describe('buildDbInvocations', () => {
  test('migrate starts postgres, runs dbmate migrate, then regenerates types and queries', () => {
    expect(buildDbInvocations('migrate')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
      TYPES,
      QUERIES,
    ]);
  });

  test('status starts postgres then runs dbmate status', () => {
    expect(buildDbInvocations('status')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'status'] },
    ]);
  });
});

const BUILD_DEPS = {
  command: 'pnpm',
  args: ['turbo', 'run', 'build', '--filter=@bandwich/db^...', '--output-logs=errors-only'],
};

describe('buildResetInvocations', () => {
  const RESET = [
    { command: 'docker', args: ['compose', 'down', '--volumes', '--remove-orphans'] },
    START,
    AUTH,
    { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
    TYPES,
    QUERIES,
  ];

  test('wipes the volume, starts postgres, migrates, regenerates types and queries, then seeds', () => {
    expect(buildResetInvocations({ seed: true })).toEqual([
      ...RESET,
      BUILD_DEPS,
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'seed', '--', '--seed', '1'] },
      SYNC_AUTH,
    ]);
  });

  test('stops after regenerating when seeding is off', () => {
    expect(buildResetInvocations({ seed: false })).toEqual(RESET);
  });
});

describe('buildSeedInvocations', () => {
  test('starts postgres, builds what the seed imports, seeds with the default seed, then fills the auth emulator', () => {
    expect(buildSeedInvocations({})).toEqual([
      START,
      AUTH,
      BUILD_DEPS,
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'seed', '--', '--seed', '1'] },
      SYNC_AUTH,
    ]);
  });

  test('passes the user count and seed through to the seed script', () => {
    expect(buildSeedInvocations({ userCount: '50', seed: '42' }).at(-2)).toEqual({
      command: 'pnpm',
      args: ['--filter', '@bandwich/db', 'seed', '--', '--seed', '42', '--user-count', '50'],
    });
  });
});

describe('buildPsqlInvocations', () => {
  const psql = (user: string, ...extra: string[]) => ({
    command: 'docker',
    args: [
      'compose',
      'exec',
      '-e',
      `PGUSER=${user}`,
      'postgres',
      'sh',
      '-c',
      'exec psql -d "$POSTGRES_DB" "$@"',
      'psql',
      ...extra,
    ],
  });

  test('starts postgres, then opens psql in the container as the application role', () => {
    expect(buildPsqlInvocations({}, [])).toEqual([START, psql('application')]);
  });

  test('connects as another role and passes extra arguments through to psql', () => {
    expect(buildPsqlInvocations({ user: 'bandwich' }, ['-c', 'select 1']).at(-1)).toEqual(
      psql('bandwich', '-c', 'select 1'),
    );
  });
});
