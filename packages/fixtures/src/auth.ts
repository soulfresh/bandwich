import { faker } from '@faker-js/faker';
import { Factory, type DeepPartial } from 'fishery';
import type { AuthToken } from '@bandwich/types';
import { personFields } from './db/users.js';

/** Options that shape a token without being fields on it. */
interface AuthTokenOptions {
  /** The Firebase provider id the user signed in with. */
  signInProvider: string;
}

function authTokenFields(
  params: DeepPartial<AuthToken>,
  { signInProvider = 'google.com' }: Partial<AuthTokenOptions>,
) {
  const person = personFields();

  // `in`, not `??`: withoutEmail() passes undefined to mean no email at all.
  const email = 'email' in params ? params.email : person.email;
  const userId = params.uid ?? person.auth_id ?? faker.string.uuid();
  const authTime = params.auth_time ?? Math.floor(Date.now() / 1000);

  return {
    name: params.name ?? [person.first_name, person.last_name].filter(Boolean).join(' '),
    picture: params.picture ?? `https://example.com/photos/${userId}.png`,
    email: email,
    email_verified: params.email_verified ?? true,
    auth_time: authTime,
    user_id: userId,
    firebase: {
      identities: { ...(email && { email: [email] }), [signInProvider]: [userId] },
      sign_in_provider: signInProvider,
    },
    iat: params.iat ?? authTime,
    exp: params.exp ?? authTime + 3600,
    aud: 'demo-app',
    iss: 'https://example.com/demo-app',
    sub: userId,
    uid: userId,
  };
}

export class AuthTokenFactory extends Factory<AuthToken, AuthTokenOptions> {
  /** A token whose email address the provider has verified. This is the default. */
  verified() {
    return this.params({ email_verified: true });
  }

  /** A token whose email address has not been verified. */
  unverified() {
    return this.params({ email_verified: false });
  }

  /** A token for a user whose provider shared no email address. */
  withoutEmail() {
    return this.params({ email: undefined, email_verified: undefined });
  }

  /** A token for a user whose provider shared no name. */
  withoutName() {
    return this.params({ name: undefined });
  }

  /** A token for a user with no profile picture. */
  withoutPicture() {
    return this.params({ picture: undefined });
  }

  /** A token from signing in with Google. This is the default. */
  google() {
    return this.transient({ signInProvider: 'google.com' });
  }
}

export const authTokenFactory = AuthTokenFactory.define(({ params, transientParams }) =>
  authTokenFields(params, transientParams),
);
