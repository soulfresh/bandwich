import { buildDbInvocations } from './db.ts';

const START = { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] };
const TYPES = { command: 'pnpm', args: ['--filter', '@bandwich/types', 'generate'] };

describe('buildDbInvocations', () => {
  test('migrate starts postgres, runs dbmate migrate, then regenerates types', () => {
    expect(buildDbInvocations('migrate')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
      TYPES,
    ]);
  });

  test('status starts postgres then runs dbmate status', () => {
    expect(buildDbInvocations('status')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'status'] },
    ]);
  });

  test('reset wipes the volume, starts postgres, migrates, then regenerates types', () => {
    expect(buildDbInvocations('reset')).toEqual([
      { command: 'docker', args: ['compose', 'down', '--volumes', '--remove-orphans'] },
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
      TYPES,
    ]);
  });
});
