import { login } from './auth/login.js';

/** Need a valid token. */
export const privateRoutes = [] as const;

/** Need a valid token and a user in our database. */
export const userRoutes = [login] as const;
