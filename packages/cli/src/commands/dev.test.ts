import { spawnSync } from 'node:child_process';
import { createProgram } from '../program.ts';
import { buildDevInvocations } from './dev.ts';

jest.mock('node:child_process', () => ({ spawnSync: jest.fn(() => ({ status: 0 })) }));

describe('buildDevInvocations', () => {
  test('api starts postgres, migrates, regenerates types and queries, fills the auth emulator, then runs the dev:api script', () => {
    expect(buildDevInvocations('api')).toEqual([
      { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] },
      { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'firebase-auth'] },
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/types', 'generate'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'generate'] },
      { command: 'pnpm', args: ['--filter', '@bandwich/db', 'sync-auth'] },
      { command: 'pnpm', args: ['dev:api'] },
    ]);
  });

  test('mobile runs the dev:mobile script', () => {
    expect(buildDevInvocations('mobile')).toEqual([{ command: 'pnpm', args: ['dev:mobile'] }]);
  });
});

describe('bw dev mobile', () => {
  test.each([[['--web']], [['--ios', '--clear']], [['--port', '8090']]])(
    'passes %j through to expo unchanged',
    async (args) => {
      await createProgram('/repo').parseAsync(['dev', 'mobile', ...args], { from: 'user' });
      expect(spawnSync).toHaveBeenCalledWith(
        'pnpm',
        ['dev:mobile', ...args],
        expect.objectContaining({ cwd: '/repo' }),
      );
    },
  );
});
