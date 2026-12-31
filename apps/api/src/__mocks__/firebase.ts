import { authTokenFactory } from '@bandwich/fixtures';
import type { AuthToken } from '@bandwich/types';
import { VALID_TOKEN } from '../testing/auth.js';

/**
 * Stands in for `src/firebase.ts` in test files that call
 * `jest.mock('<path>/firebase.js')`. Accepts VALID_TOKEN and rejects anything
 * else, like the real verifier.
 *
 * Override a single call with `mockResolvedValueOnce` or
 * `mockRejectedValueOnce`. Without `Once` the override leaks into later tests:
 * `clearMocks` resets recorded calls, not implementations.
 *
 * Test-only: excluded from the build by tsconfig.build.json.
 */
export const verifyIdToken = jest.fn(async (idToken: string): Promise<AuthToken> => {
  if (idToken !== VALID_TOKEN) {
    throw Object.assign(new Error('invalid token'), { code: 'auth/argument-error' });
  }
  return authTokenFactory.build({ uid: 'auth-1' });
});
