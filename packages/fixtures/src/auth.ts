import { faker } from '@faker-js/faker';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { Factory, type DeepPartial } from 'fishery';
import type { OmitIndexSignature } from '@bandwich/types';
import { personFields } from './users.js';

export type AuthToken = OmitIndexSignature<DecodedIdToken> & {
  name?: string;
};

function authTokenFields(params: DeepPartial<AuthToken>) {
  const person = personFields({});

  const email = params.email ?? person.email;
  const userId = params.uid ?? person.auth_id ?? faker.string.uuid();
  const authTime = params.auth_time ?? Math.floor(Date.now() / 1000);

  return {
    name: params.name ?? [person.first_name, person.last_name].filter(Boolean).join(' '),
    email: email,
    email_verified: params.email_verified ?? true,
    auth_time: authTime,
    user_id: userId,
    firebase: {
      identities: { email: [email], 'google.com': [userId] },
      sign_in_provider: 'google.com',
    },
    iat: params.iat ?? authTime,
    exp: params.exp ?? authTime + 3600,
    aud: 'demo-app',
    iss: 'https://example.com/demo-app',
    sub: userId,
    uid: userId,
  };
}

export class AuthTokenFactory extends Factory<AuthToken> {
  /** A user who has been invited but has not signed up: no auth id yet. */
  verified() {
    return this.params({ email_verified: true });
  }

  /** A user with no last name. */
  unverified() {
    return this.params({ email_verified: false });
  }

  google() {
    return this.params({
      firebase: {
        identities: {
          email: [],
          'google.com': [],
        },
        sign_in_provider: 'google.com',
      },
    });
  }
}

export const authTokenFactory = AuthTokenFactory.define(({ params }) => authTokenFields(params));
