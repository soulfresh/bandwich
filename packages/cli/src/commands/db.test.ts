import { buildDbInvocations } from './db.ts';

const START = { command: 'docker', args: ['compose', 'up', '-d', '--wait', 'postgres'] };

describe('buildDbInvocations', () => {
  test('migrate starts postgres then runs dbmate migrate', () => {
    expect(buildDbInvocations('migrate')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
    ]);
  });

  test('status starts postgres then runs dbmate status', () => {
    expect(buildDbInvocations('status')).toEqual([
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'status'] },
    ]);
  });

  test('reset wipes the volume, starts postgres, then migrates', () => {
    expect(buildDbInvocations('reset')).toEqual([
      { command: 'docker', args: ['compose', 'down', '--volumes', '--remove-orphans'] },
      START,
      { command: 'docker', args: ['compose', 'run', '--rm', 'dbmate', 'migrate'] },
    ]);
  });
});
