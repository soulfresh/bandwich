import { users, usersInitializer } from '@bandwich/types';
import { nullCombinations, nullableKeys, randomNulls } from './nulls.js';
import { seedFixtures } from './seed.js';
import { newUserFactory } from './users.js';

/** A stand-in for a Kanel Zod object schema: `a` and `c` accept null, `b` does not. */
const schema = {
  shape: {
    a: { safeParse: (v: unknown) => ({ success: v === null || typeof v === 'string' }) },
    b: { safeParse: (v: unknown) => ({ success: typeof v === 'string' }) },
    c: { safeParse: (v: unknown) => ({ success: v === null || typeof v === 'number' }) },
  },
  parse: (v: unknown) => v as { a: string | null; b: string; c: number | null },
};

describe('nullableKeys', () => {
  test('lists the columns that accept null, in schema order', () => {
    expect(nullableKeys(schema)).toEqual(['a', 'c']);
  });

  test('follows the generated users schema: nullable columns in, required and defaulted out', () => {
    const keys = nullableKeys(usersInitializer);
    expect(keys).toEqual(expect.arrayContaining(['auth_id', 'last_name']));
    expect(keys).not.toEqual(expect.arrayContaining(['email']));
    expect(keys).not.toEqual(expect.arrayContaining(['id']));
    expect(keys).not.toEqual(expect.arrayContaining(['created_at']));
  });
});

describe('nullCombinations', () => {
  test('gives every combination of null across the nullable columns, all set first', () => {
    expect(nullCombinations(schema)).toEqual([{}, { a: null }, { c: null }, { a: null, c: null }]);
  });

  test('has 2^n entries for the users schema', () => {
    expect(nullCombinations(usersInitializer)).toHaveLength(
      2 ** nullableKeys(usersInitializer).length,
    );
    expect(nullCombinations(users)).toHaveLength(2 ** nullableKeys(users).length);
  });

  test('every combination builds a user the schema accepts', () => {
    for (const combo of nullCombinations(usersInitializer)) {
      const user = newUserFactory.build(combo);
      expect(() => usersInitializer.parse(user)).not.toThrow();
      for (const key of Object.keys(combo)) {
        expect(user[key as keyof typeof user]).toBeNull();
      }
    }
  });
});

describe('randomNulls', () => {
  test('a rate of 0 nulls nothing and a rate of 1 nulls every nullable column', () => {
    expect(randomNulls(schema, 0)).toEqual({});
    expect(randomNulls(schema, 1)).toEqual({ a: null, c: null });
  });

  test('is repeatable under seedFixtures', () => {
    seedFixtures(3);
    const first = Array.from({ length: 20 }, () => randomNulls(schema, 0.5));
    seedFixtures(3);
    const second = Array.from({ length: 20 }, () => randomNulls(schema, 0.5));
    expect(second).toEqual(first);
  });

  test('nulls a column about as often as the rate says', () => {
    seedFixtures(11);
    const draws = Array.from({ length: 2000 }, () => randomNulls(schema, 0.25));
    const nulledA = draws.filter((d) => 'a' in d).length / draws.length;
    expect(nulledA).toBeGreaterThan(0.2);
    expect(nulledA).toBeLessThan(0.3);
  });
});
