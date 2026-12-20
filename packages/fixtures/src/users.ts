import { faker } from '@faker-js/faker';
import type { Users, UsersId, UsersInitializer } from '@bandwich/types';
import { Factory } from 'fishery';
import { nextSequence } from './sequence.js';

/** Lower-case letters and digits only, so any name makes a valid email local part. */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The columns a person supplies: names, email, and the auth provider's id.
 * Emails are at example.com (reserved, RFC 2606) so seeded data can never
 * address a real person, carry a process-wide sequence number so they never
 * collide, and are already lower case, the form the database stores.
 */
function personFields() {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  return {
    first_name: firstName,
    last_name: lastName,
    email: `${slug(firstName)}.${slug(lastName)}.${nextSequence()}@example.com`,
    // Shaped like a Firebase Auth uid: 28 alphanumeric characters.
    auth_id: faker.string.alphanumeric(28) as string | null,
  };
}

export class NewUserFactory extends Factory<UsersInitializer> {
  /** A user who has been invited but has not signed up: no auth id yet. */
  invited() {
    return this.params({ auth_id: null });
  }
}

export class UserFactory extends Factory<Users> {
  /** A user who has been invited but has not signed up: no auth id yet. */
  invited() {
    return this.params({ auth_id: null });
  }
}

/**
 * Users as the application inserts them (`UsersInitializer`): no id or
 * timestamps, which the database generates. Use for seeding and for
 * request payloads.
 */
export const newUserFactory = NewUserFactory.define(() => personFields());

/**
 * Users as stored rows (`Users`), with an id and timestamps, for tests and
 * stories that need data shaped like a query result. Ids are random v4
 * uuids, not the database's v7.
 */
export const userFactory = UserFactory.define(() => {
  const createdAt = faker.date.past({ years: 2 });
  return {
    id: faker.string.uuid() as UsersId,
    ...personFields(),
    created_at: createdAt,
    updated_at: faker.date.between({ from: createdAt, to: faker.defaultRefDate() }),
  };
});
