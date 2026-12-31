import { login } from './auth/login.js';
import { signup } from './auth/signup.js';

/** Need a valid token. */
export const privateRoutes = [signup] as const;

/** Need a valid token and a user in our database. */
export const userRoutes = [login] as const;
