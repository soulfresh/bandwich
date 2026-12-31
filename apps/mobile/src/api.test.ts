import { api } from './api';

jest.mock('@/services/auth', () => ({ getIdToken: async () => 'tok' }));

const userId = '0199aaaa-0000-7000-8000-000000000001';
let fetchMock: jest.SpyInstance;

beforeEach(() => {
  fetchMock = jest.spyOn(globalThis, 'fetch');
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('sends the request with the token and returns the response', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ userId })));
  await expect(api.login()).resolves.toEqual({ userId });

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toMatch(/\/v1\/auth\/login$/);
  expect(init.method).toBe('POST');
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer tok');
});

test('passes on a network failure', async () => {
  const error = new TypeError('Failed to fetch');
  fetchMock.mockRejectedValue(error);
  await expect(api.login()).rejects.toBe(error);
});
