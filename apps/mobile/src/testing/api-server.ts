import { setupServer } from 'msw/node';
import type { ApiClient } from '@bandwich/api-client';
import { mockApi } from '@bandwich/fixtures/msw';

// Fails to compile when a method of the API client has no mock. It is checked
// here because the fixtures package cannot depend on the client: the client
// reads the API's types, and the API's tests use the fixtures.
mockApi satisfies Record<keyof ApiClient, unknown>;

/**
 * Answers the app's API requests in tests. setup-api.ts runs it for every
 * test, with a success from every route. In a test, override what matters:
 *
 *   server.use(mockApi.login.error(403, 'account_not_found'));
 */
export const server = setupServer();

let unhandled: string[] = [];

export function startServer() {
  server.listen({
    onUnhandledFrame: ({ frame }) => {
      const request = (frame.data as { request?: Request }).request;
      unhandled.push(
        request ? `${request.method} ${request.url}` : `a ${frame.protocol} connection`,
      );
      // Without this the request goes on to the network. MSW's own `defaults.error()` only logs.
      throw new Error('No mock answers this request');
    },
  });
}

/**
 * Fail if a request had no mock. MSW only makes the request fail, which the app
 * handles like any network failure, so the test could still pass.
 */
export function assertAllRequestsHandled() {
  const requests = unhandled;
  unhandled = [];
  if (requests.length) {
    throw new Error(`No mock answers these requests:\n  ${requests.join('\n  ')}`);
  }
}
