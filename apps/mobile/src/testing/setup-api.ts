import { seedFixtures } from '@bandwich/fixtures';
import { defaultHandlers } from '@bandwich/fixtures/msw';
import { assertAllRequestsHandled, server, startServer } from './api-server';

beforeAll(startServer);

beforeEach(() => {
  // The same data in every run. This also drops the last test's overrides.
  seedFixtures(1);
  server.resetHandlers(...defaultHandlers());
});

afterEach(assertAllRequestsHandled);

afterAll(() => server.close());
