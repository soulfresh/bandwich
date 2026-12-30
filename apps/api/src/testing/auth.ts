/** The one bearer token that `src/__mocks__/firebase.ts` accepts. */
export const VALID_TOKEN = 'valid-token';

/** Request headers for a signed-in caller, or for one sending `token`. */
export const authHeaders = (token = VALID_TOKEN) => ({ authorization: `Bearer ${token}` });
