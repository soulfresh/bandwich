import { faker } from '@faker-js/faker';

/**
 * The part of a Kanel-generated Zod object schema these helpers read. The
 * generated schemas are typed as `z.Schema<T>`, which hides `shape`, so
 * `parse` carries the row type and `shape` is read at runtime.
 */
interface ObjectSchema<T> {
  parse(value: unknown): T;
}

type Shape = Record<string, { safeParse(value: unknown): { success: boolean } }>;

/** An override that sets some nullable columns to null; the factory fills the rest. */
export type NullOverride<T> = { [K in keyof T as null extends T[K] ? K : never]?: null };

/**
 * The columns of a generated object schema that accept null, in schema
 * order. Read from the schema, so a column made NOT NULL in a migration
 * drops out once the types are regenerated, and a new nullable one joins.
 */
export function nullableKeys<T>(schema: ObjectSchema<T>): (keyof NullOverride<T> & string)[] {
  const shape = (schema as unknown as { shape: Shape }).shape;
  return Object.keys(shape).filter(
    (key) => shape[key]!.safeParse(null).success,
  ) as (keyof NullOverride<T> & string)[];
}

/**
 * One override per combination of null and not null across the nullable
 * columns: 2^n of them, the all-set combination first. Pass each to a
 * factory's `build()` to get every shape of row the schema allows, for
 * seeding or for a table-driven test.
 */
export function nullCombinations<T>(schema: ObjectSchema<T>): NullOverride<T>[] {
  const keys = nullableKeys(schema);
  return Array.from({ length: 2 ** keys.length }, (_, mask) => {
    const combo: NullOverride<T> = {};
    keys.forEach((key, bit) => {
      if (mask & (1 << bit)) combo[key] = null;
    });
    return combo;
  });
}

/**
 * An override that sets each nullable column to null with probability
 * `rate`, drawn from the shared Faker, so it is repeatable after
 * `seedFixtures()`. For realistic filler data, not for tests: a test should
 * name the state it needs with a trait such as `invited()`.
 */
export function randomNulls<T>(schema: ObjectSchema<T>, rate: number): NullOverride<T> {
  const combo: NullOverride<T> = {};
  for (const key of nullableKeys(schema)) {
    if (faker.datatype.boolean({ probability: rate })) combo[key] = null;
  }
  return combo;
}
