import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestDetails = {
  requestId: string;
  method: string;
  path: string;
};

/**
 * The request being handled, readable from any code it calls. For logging only:
 * nothing in a function's signature shows that it reads this, so values that
 * affect behaviour, such as the caller's identity, belong in `c.var`.
 *
 * An event from an object shared between requests, such as a pooled database
 * connection, can carry another request's details. Bind such a listener with
 * `AsyncLocalStorage.bind()`, or run it with `undefined`.
 */
export const requestContext = new AsyncLocalStorage<RequestDetails | undefined>();
