import { assertAllRequestsHandled } from './api-server';

test('a request that no mock answers fails the test, even if the app catches the error', async () => {
  await fetch('http://api.test/v1/no-such-route').catch(() => {});
  expect(assertAllRequestsHandled).toThrow('GET http://api.test/v1/no-such-route');
});

test('a request is reported only once', () => {
  expect(assertAllRequestsHandled).not.toThrow();
});
