import type { HttpHandler } from 'msw';
import { userFactory } from '../db/users.js';
import { mockApi } from './mock-api.js';

/**
 * A success from every route, for tests to override. Responses that must agree
 * with each other are built from the same objects here; the rest build their
 * own data.
 */
export function defaultHandlers(): HttpHandler[] {
  const currentUser = userFactory.build();

  const shared: Partial<Record<keyof typeof mockApi, HttpHandler>> = {
    login: mockApi.login({ userId: currentUser.id }),
  };
  const names = Object.keys(mockApi) as (keyof typeof mockApi)[];
  return names.map((name) => shared[name] ?? mockApi[name]());
}
