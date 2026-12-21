import { usersInitializer, users } from '@bandwich/types';
import { nullableKeys } from './nulls.js';
import { newUserFactory, userFactory, userProfile } from './users.js';
import { seedFixtures } from './seed.js';

describe('newUserFactory', () => {
  test('builds a signed-up user with names, email and auth id', () => {
    const user = newUserFactory.build();

    expect(user.first_name).toEqual(expect.any(String));
    expect(user.last_name).toEqual(expect.any(String));
    expect(user.email).toEqual(expect.any(String));
    expect(user.auth_id).toEqual(expect.any(String));
  });

  test('leaves database-generated columns unset', () => {
    const user = newUserFactory.build();

    expect(user).not.toHaveProperty('id');
    expect(user).not.toHaveProperty('created_at');
    expect(user).not.toHaveProperty('updated_at');
  });

  test('builds emails already in the stored form: lower case, no surrounding spaces', () => {
    for (const { email } of newUserFactory.buildList(200)) {
      expect(email).toBe(email.trim().toLowerCase());
    }
  });

  test('builds the email from names passed in, keeping it generated', () => {
    const user = newUserFactory.build({ first_name: "Sam O'Neil", last_name: 'Rivera' });

    expect(user.first_name).toBe("Sam O'Neil");
    expect(user.email).toMatch(/^samoneil\.rivera\.\d+@example\.com$/);
  });

  test('falls back to a generated name in the email when a name has no ASCII letters', () => {
    expect(newUserFactory.build({ first_name: '李', last_name: 'Rivera' }).email).toMatch(
      /^[a-z0-9]+\.rivera\.\d+@example\.com$/,
    );
  });

  test('leaves a null last name out of the email', () => {
    const user = newUserFactory.build({ first_name: 'Sam', last_name: null });

    expect(user.last_name).toBeNull();
    expect(user.email).toMatch(/^sam\.\d+@example\.com$/);
  });

  test('leaves a null first name out of the email', () => {
    expect(newUserFactory.build({ first_name: null, last_name: 'Rivera' }).email).toMatch(
      /^rivera\.\d+@example\.com$/,
    );
  });

  test('uses generated names in the email when both names are null', () => {
    const user = newUserFactory.build({ first_name: null, last_name: null });

    expect(user.first_name).toBeNull();
    expect(user.last_name).toBeNull();
    expect(user.email).toMatch(/^[a-z0-9]+\.[a-z0-9]+\.\d+@example\.com$/);
  });

  test('overriding a name does not change the users generated after it', () => {
    seedFixtures(7);
    newUserFactory.build();
    const plain = newUserFactory.build();
    seedFixtures(7);
    newUserFactory.build({ first_name: 'Sam', last_name: 'Rivera' });
    const afterOverride = newUserFactory.build();

    expect(afterOverride.first_name).toBe(plain.first_name);
    expect(afterOverride.auth_id).toBe(plain.auth_id);
  });

  test('builds emails at the reserved example.com domain', () => {
    expect(newUserFactory.build().email).toMatch(/^[a-z0-9.]+@example\.com$/);
  });

  test('never repeats an email within a process, even across factories', () => {
    const emails = [...newUserFactory.buildList(2000), ...userFactory.buildList(2000)].map(
      (u) => u.email,
    );

    expect(new Set(emails).size).toBe(emails.length);
  });

  test('invited() builds a user with no auth id', () => {
    expect(newUserFactory.invited().build().auth_id).toBeNull();
  });

  test('withoutLastName() builds a user with no last name, and traits combine', () => {
    const user = newUserFactory.invited().withoutLastName().build();
    expect(user.last_name).toBeNull();
    expect(user.auth_id).toBeNull();
  });

  test('builds values the generated initializer schema accepts', () => {
    expect(() => usersInitializer.parse(newUserFactory.build())).not.toThrow();
    expect(() => usersInitializer.parse(newUserFactory.invited().build())).not.toThrow();
  });
});

describe('userFactory', () => {
  test('builds a stored row with a uuid id and timestamps', () => {
    const user = userFactory.build();

    expect(user.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(user.created_at).toBeInstanceOf(Date);
    expect(user.updated_at).toBeInstanceOf(Date);
  });

  test('never builds a row updated before it was created', () => {
    for (const user of userFactory.buildList(200)) {
      expect(user.updated_at.getTime()).toBeGreaterThanOrEqual(user.created_at.getTime());
    }
  });

  test('invited() builds a row with no auth id', () => {
    expect(userFactory.invited().build().auth_id).toBeNull();
  });

  test('withoutLastName() builds a row with no last name', () => {
    expect(userFactory.withoutLastName().build().last_name).toBeNull();
  });

  test('builds values the generated row schema accepts', () => {
    expect(() => users.parse(userFactory.build())).not.toThrow();
  });
});

describe('userProfile', () => {
  test('null rates are probabilities', () => {
    for (const rate of Object.values(userProfile.nullRates)) {
      expect(rate).toBeGreaterThanOrEqual(0);
      expect(rate).toBeLessThanOrEqual(1);
    }
  });

  test('has a null rate for every nullable column of the generated schema', () => {
    expect(Object.keys(userProfile.nullRates).sort()).toEqual(
      nullableKeys(usersInitializer).sort(),
    );
  });
});

describe('seedFixtures', () => {
  test('makes builds repeatable', () => {
    seedFixtures(42);
    const first = [newUserFactory.buildList(5), userFactory.buildList(5)];
    seedFixtures(42);
    const second = [newUserFactory.buildList(5), userFactory.buildList(5)];

    expect(second).toEqual(first);
  });

  test('different seeds build different users', () => {
    seedFixtures(1);
    const a = newUserFactory.build();
    seedFixtures(2);
    const b = newUserFactory.build();

    expect(b).not.toEqual(a);
  });
});
