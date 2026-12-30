import { createApiClient } from '@bandwich/api-client';
import { getIdToken } from '@/auth';

export const api = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080',
  getToken: getIdToken,
});
