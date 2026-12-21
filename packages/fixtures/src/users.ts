import { faker } from '@faker-js/faker';
import type { Users, UsersId, UsersInitializer } from '@bandwich/types';
import { Factory } from 'fishery';
import type { Profile } from './nulls.js';
import { nextSequence } from './sequence.js';

/** Lower-case letters and digits only, so any name makes a valid email local part. */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The columns a person supplies: names, email, and the auth provider's id.
 * Emails are at example.com (reserved, RFC 2606) so seeded data can never
 * address a real person, carry a process-wide sequence number so they never
 * collide, and are already lower case, the form the database stores. The
 * email follows the names passed to `build()`, so `build({ first_name:
 * 'Sam' })` gets a `sam.` address; a name passed as `null` is left out
 * (`sam.3@`), unless both are null, when the generated names are used.
 * Faker is called either way, so overriding a name does not change the data
 * generated after it.
 */
function personFields(params: { first_name?: string | null; last_name?: string | null }) {
  const fakeFirst = faker.person.firstName();
  const fakeLast = faker.person.lastName();
  const firstName = params.first_name ?? fakeFirst;
  const lastName = params.last_name ?? fakeLast;
  // A name with no ASCII letters slugs to '', so fall back to the fake one.
  let parts = [
    params.first_name === null ? '' : slug(firstName) || slug(fakeFirst),
    params.last_name === null ? '' : slug(lastName) || slug(fakeLast),
  ].filter(Boolean);
  if (parts.length === 0) parts = [slug(fakeFirst), slug(fakeLast)];
  return {
    first_name: firstName,
    last_name: lastName,
    email: `${parts.join('.')}.${nextSequence()}@example.com`,
    // Shaped like a Firebase Auth uid: 28 alphanumeric characters.
    auth_id: faker.string.alphanumeric(28) as string | null,
  };
}

/**
 * What real users look like, shared by both factories. Used for random
 * seed data, not by `build()`: factories build fully populated users and
 * tests opt into nulls with traits.
 */
export const userProfile = {
  nullRates: {
    // Invited but not signed up yet.
    auth_id: 0.3,
    // Becoming NOT NULL: delete this line once the migration lands and the
    // types are regenerated (it will then fail the typecheck).
    first_name: 0,
    last_name: 0.2,
  },
} satisfies Profile<UsersInitializer>;

export class NewUserFactory extends Factory<UsersInitializer> {
  /** A user who has been invited but has not signed up: no auth id yet. */
  invited() {
    return this.params({ auth_id: null });
  }

  /** A user with no last name. */
  withoutLastName() {
    return this.params({ last_name: null });
  }
}

export class UserFactory extends Factory<Users> {
  /** A user who has been invited but has not signed up: no auth id yet. */
  invited() {
    return this.params({ auth_id: null });
  }

  /** A user with no last name. */
  withoutLastName() {
    return this.params({ last_name: null });
  }
}

/**
 * Users as the application inserts them (`UsersInitializer`): no id or
 * timestamps, which the database generates. Use for seeding and for
 * request payloads.
 */
export const newUserFactory = NewUserFactory.define(({ params }) => personFields(params));

/**
 * Users as stored rows (`Users`), with an id and timestamps, for tests and
 * stories that need data shaped like a query result. Ids are random v4
 * uuids, not the database's v7.
 */
export const userFactory = UserFactory.define(({ params }) => {
  const createdAt = faker.date.past({ years: 2 });
  return {
    id: faker.string.uuid() as UsersId,
    ...personFields(params),
    created_at: createdAt,
    updated_at: faker.date.between({ from: createdAt, to: faker.defaultRefDate() }),
  };
});
