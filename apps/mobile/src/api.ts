import { createApiClient } from '@bandwich/api-client';
import { getIdToken } from '@/services/auth';
import { apiClientLogger } from '@/services/logging';
import { green, red, yellow } from '@bandwich/logger';

const SLOW = 1_000;
const MEDIUM = 500;

/** `fetch`, with a log line per request. Leaves out the query string, headers and bodies. */
const loggedFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const request = [init?.method ?? 'GET', new URL(url).pathname];
  const start = performance.now();

  const duration = () => {
    const d = Math.round(performance.now() - start);
    const color = d > SLOW ? red : d > MEDIUM ? yellow : green;
    return { d, color };
  };

  try {
    const response = await fetch(input, init);
    // The API logs the same ID, so its lines for this request can be found.
    const requestId = response.headers.get('X-Request-Id');
    const { d, color } = duration();
    apiClientLogger.debug(...request, color(response.status), color(`${d}ms`), { requestId });
    return response;
  } catch (error) {
    const { d, color } = duration();
    apiClientLogger.debug(...request, 'got no response', color(`${d}ms`));
    throw error;
  }
};

export const api = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080',
  getToken: getIdToken,
  fetch: loggedFetch,
});
