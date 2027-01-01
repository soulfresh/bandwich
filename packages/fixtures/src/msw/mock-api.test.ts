import { setupServer } from 'msw/node';
import { ErrorEnvelopeSchema } from '@bandwich/api-schemas';
import { seedFixtures } from '../seed.js';
import { defaultHandlers, mockApi } from './index.js';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const login = () => fetch('http://api.test/v1/auth/login', { method: 'POST', body: '{}' });
const userIdFrom = async (response: Response) =>
  ((await response.json()) as { userId: string }).userId;

describe('mockApi', () => {
  // Sent as JSON, because a Date would pass as an object and then arrive as a string.
  test.each(Object.entries(mockApi))('%s builds a response its schema accepts', (_, mock) => {
    const sent: unknown = JSON.parse(JSON.stringify(mock.factory.build()));
    expect(mock.schema.parse(sent)).toEqual(sent);
  });

  test('answers with a built response and the success status', async () => {
    server.use(mockApi.login());
    const response = await login();
    expect(response.status).toBe(200);
    expect(mockApi.login.schema.safeParse(await response.json()).success).toBe(true);
  });

  test("uses the route's own success status", async () => {
    server.use(mockApi.signup());
    const response = await fetch('http://api.test/v1/auth/signup', { method: 'POST' });
    expect(response.status).toBe(201);
  });

  test('sets the fields passed in', async () => {
    const userId = '0199aaaa-0000-7000-8000-000000000001';
    server.use(mockApi.login({ userId }));
    expect(await userIdFrom(await login())).toBe(userId);
  });

  test('answers a repeated request with the same data', async () => {
    server.use(mockApi.login());
    expect(await userIdFrom(await login())).toBe(await userIdFrom(await login()));
  });

  test('error() answers with the error envelope', async () => {
    server.use(mockApi.login.error(403, 'account_not_found', 'No account'));
    const response = await login();
    expect(response.status).toBe(403);
    expect(ErrorEnvelopeSchema.parse(await response.json())).toEqual({
      error: { code: 'account_not_found', message: 'No account' },
    });
  });

  test('error() uses the code as the message when there is none', async () => {
    server.use(mockApi.login.error(500, 'internal'));
    expect(await (await login()).json()).toEqual({
      error: { code: 'internal', message: 'internal' },
    });
  });

  test('networkError() makes the request fail', async () => {
    server.use(mockApi.login.networkError());
    // By name: Node's TypeError is not the one Jest gives to tests.
    await expect(login()).rejects.toMatchObject({ name: 'TypeError' });
  });
});

describe('defaultHandlers', () => {
  test('has a handler for every route', () => {
    expect(defaultHandlers()).toHaveLength(Object.keys(mockApi).length);
  });

  test('answers requests', async () => {
    server.use(...defaultHandlers());
    expect((await login()).status).toBe(200);
    expect(await (await fetch('http://api.test/health')).json()).toEqual({ status: 'ok' });
  });

  test('builds the same data after the same seed', async () => {
    seedFixtures(1);
    server.use(...defaultHandlers());
    const first = await userIdFrom(await login());
    seedFixtures(1);
    server.use(...defaultHandlers());
    expect(await userIdFrom(await login())).toBe(first);
  });
});
