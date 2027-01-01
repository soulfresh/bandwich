import {
  HealthResponseSchema,
  LoginResponseSchema,
  SignupResponseSchema,
} from '@bandwich/api-schemas';
import {
  healthResponseFactory,
  loginResponseFactory,
  signupResponseFactory,
} from '../api/index.js';
import { mockRoute } from './mock-route.js';

/** A mock for each method of the API client, by the same name. */
export const mockApi = {
  health: mockRoute({
    method: 'get',
    path: '/health',
    status: 200,
    schema: HealthResponseSchema,
    factory: healthResponseFactory,
  }),
  login: mockRoute({
    method: 'post',
    path: '/v1/auth/login',
    status: 200,
    schema: LoginResponseSchema,
    factory: loginResponseFactory,
  }),
  signup: mockRoute({
    method: 'post',
    path: '/v1/auth/signup',
    status: 201,
    schema: SignupResponseSchema,
    factory: signupResponseFactory,
  }),
};
