const INVALID_TOKEN_CODES = [
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
  'auth/user-not-found',
];

/**
 * How firebase-admin 14 starts the message when it cannot download Google's
 * public keys: Google answered with an error, or could not be reached. Both
 * have the code of a malformed token, `auth/argument-error`.
 */
const KEY_DOWNLOAD_FAILURES = ['Error fetching public keys', 'Error while making request'];

/**
 * Whether `verifyIdToken` failed because of the token itself. Anything else is
 * a problem on our side or Firebase's, which a new token would not fix.
 */
export function isInvalidTokenError(error: unknown): boolean {
  const { code, message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (!code || !INVALID_TOKEN_CODES.includes(code)) return false;
  return !KEY_DOWNLOAD_FAILURES.some((start) => message.startsWith(start));
}
