import { parseSeedArgs } from './args.ts';

describe('parseSeedArgs', () => {
  test('leaves the user count and seed unset by default', () => {
    expect(parseSeedArgs([])).toEqual({ userCount: undefined, seed: undefined });
  });

  test('reads the user count and the seed', () => {
    expect(parseSeedArgs(['--user-count', '5', '--seed', '42'])).toEqual({
      userCount: 5,
      seed: 42,
    });
  });

  test.each(['abc', '0', '-1', '1.5', ''])(
    'rejects a user count that is not a positive integer: %j',
    (n) => {
      expect(() => parseSeedArgs([`--user-count=${n}`])).toThrow(/--user-count must be an integer/);
    },
  );

  test.each(['abc', '1.5', ''])('rejects a seed that is not an integer: %j', (n) => {
    expect(() => parseSeedArgs([`--seed=${n}`])).toThrow(/--seed must be an integer/);
  });

  test('ignores the leading -- that `pnpm seed -- <args>` forwards', () => {
    expect(parseSeedArgs(['--', '--user-count', '5'])).toEqual({
      userCount: 5,
      seed: undefined,
    });
  });

  test('rejects an unknown option', () => {
    expect(() => parseSeedArgs(['--bands', '3'])).toThrow(/bands/);
  });
});
