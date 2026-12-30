import { spawnSync } from 'node:child_process';
import { createProgram } from '../program.ts';
import { buildDevAll, buildDevInvocations } from './dev.ts';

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

describe('buildDevAll', () => {
  const all = buildDevAll(['--web']);

  test('does the same setup as `bw dev api`, then builds what the API and the app import', () => {
    expect(all.setup).toEqual([
      ...buildDevInvocations('api').slice(0, -1),
      {
        command: 'pnpm',
        args: [
          'turbo',
          'run',
          'build',
          '--filter=@bandwich/api^...',
          '--filter=@bandwich/mobile^...',
          '--output-logs=errors-only',
        ],
      },
    ]);
  });

  test('runs the API in the background and Expo, with its arguments, in the foreground', () => {
    expect(all.background).toEqual({ name: 'api', command: 'pnpm', args: ['dev:api'] });
    expect(all.foreground).toEqual({ command: 'pnpm', args: ['dev:mobile', '--web'] });
  });
});

describe('bw dev ui', () => {
  test.each([
    ['opens a browser by default', [], ['--open']],
    ['passes other arguments through', ['--port', '6007'], ['--open', '--port', '6007']],
    ['does not repeat an explicit --open', ['--open'], ['--open']],
    ['--no-open leaves the browser alone', ['--no-open', '--port', '6007'], ['--port', '6007']],
  ])('%s', async (_, args, expected) => {
    await createProgram('/repo').parseAsync(['dev', 'ui', ...args], { from: 'user' });
    expect(spawnSync).toHaveBeenCalledWith(
      'pnpm',
      ['dev:storybook', ...expected],
      expect.objectContaining({ cwd: '/repo' }),
    );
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
