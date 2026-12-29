import { buildDevInvocations } from './dev.ts';

describe('buildDevInvocations', () => {
  test('api starts postgres, migrates, regenerates types and queries, then runs the dev:api script', () => {
    expect(buildDevInvocations('api')).toEqual([
      { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] },
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/types', 'generate'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'generate'] },
      { command: 'pnpm', args: ['dev:api'] },
    ]);
  });
});
