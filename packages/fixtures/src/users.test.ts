import { usersInitializer, users } from '@bandwich/types';
import { newUserFactory, userFactory } from './users.js';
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

  test('builds values the generated row schema accepts', () => {
    expect(() => users.parse(userFactory.build())).not.toThrow();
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
