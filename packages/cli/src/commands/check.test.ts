import { buildCheckInvocations, buildFixInvocations } from './check.ts';

describe('buildCheckInvocations', () => {
  test('runs lint, typecheck, and the Prettier check in one Turbo run that keeps going', () => {
    expect(buildCheckInvocations()).toEqual([
      {
        command: 'pnpm',
        args: [
          'exec',
          'turbo',
          'run',
          'lint',
          'lint:root',
          'typecheck',
          'format:check',
          '--continue',
        ],
      },
    ]);
  });
});

describe('buildFixInvocations', () => {
  test('applies ESLint fixes and typechecks, then formats with Prettier last', () => {
    expect(buildFixInvocations()).toEqual([
      {
        command: 'pnpm',
        args: ['exec', 'turbo', 'run', 'lint:fix', 'lint:root:fix', 'typecheck', '--continue'],
      },
      { command: 'pnpm', args: ['exec', 'turbo', 'run', 'format', '--', '--list-different'] },
    ]);
  });
});
