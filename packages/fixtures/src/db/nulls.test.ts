import { users, usersInitializer } from '@bandwich/types';
import { nullCombinations, nullableKeys, randomNulls, type NullRates } from './nulls.js';
import { seedFixtures } from '../seed.js';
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
  type Row = { a: string | null; b: string; c: number | null };

  test('nulls each column at its own rate', () => {
    expect(randomNulls<Row>({ a: 0, c: 1 })).toEqual({ c: null });
    expect(randomNulls<Row>({ a: 1, c: 0 })).toEqual({ a: null });
  });

  test('is repeatable under seedFixtures', () => {
    const rates = { a: 0.5, c: 0.5 };
    seedFixtures(3);
    const first = Array.from({ length: 20 }, () => randomNulls<Row>(rates));
    seedFixtures(3);
    const second = Array.from({ length: 20 }, () => randomNulls<Row>(rates));
    expect(second).toEqual(first);
  });

  test('nulls each column about as often as its rate says', () => {
    seedFixtures(11);
    const draws = Array.from({ length: 4000 }, () => randomNulls<Row>({ a: 0.2, c: 0.6 }));
    const share = (key: string) => draws.filter((d) => key in d).length / draws.length;
    expect(share('a')).toBeGreaterThan(0.17);
    expect(share('a')).toBeLessThan(0.23);
    expect(share('c')).toBeGreaterThan(0.56);
    expect(share('c')).toBeLessThan(0.64);
  });

  test.each([-0.1, 1.1, Number.NaN])('rejects a rate outside 0 to 1: %p', (rate) => {
    expect(() => randomNulls<Row>({ a: rate, c: 0 })).toThrow(RangeError);
  });

  test('NullRates requires a rate for every nullable column and allows no others', () => {
    // @ts-expect-error every nullable column needs a rate
    const missing: NullRates<Row> = { a: 0.1 };
    // @ts-expect-error only nullable columns can have a rate
    const notNullable: NullRates<Row> = { a: 0.1, b: 0.2, c: 0.3 };
    expect([missing, notNullable]).toHaveLength(2);
  });
});
