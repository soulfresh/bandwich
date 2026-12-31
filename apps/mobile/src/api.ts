import { createApiClient } from '@bandwich/api-client';
import { getIdToken } from '@/services/auth';
import { apiClientLogger } from '@/services/logging';

/** `fetch`, with a log line per request. Leaves out the query string, headers and bodies. */
const loggedFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const request = [init?.method ?? 'GET', new URL(url).pathname];
  const start = performance.now();
  const duration = () => `${Math.round(performance.now() - start)}ms`;

  try {
    const response = await fetch(input, init);
    // The API logs the same ID, so its lines for this request can be found.
    const requestId = response.headers.get('X-Request-Id');
    apiClientLogger.debug(...request, response.status, duration(), `requestId=${requestId}`);
    return response;
  } catch (error) {
    apiClientLogger.debug(...request, 'got no response', duration());
    throw error;
  }
};

export const api = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080',
  getToken: getIdToken,
  fetch: loggedFetch,
});
