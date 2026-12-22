import { seedConnectionString } from './connection.ts';

describe('seedConnectionString', () => {
  test('connects as application to the local dev database by default', () => {
    expect(seedConnectionString({})).toBe(
      'postgres://application:application@127.0.0.1:5432/bandwich',
    );
  });

  test('uses the password, port and database name from the environment', () => {
    expect(
      seedConnectionString({
        APPLICATION_PASSWORD: 'pw',
        POSTGRES_PORT: '6543',
        POSTGRES_DB: 'db',
      }),
    ).toBe('postgres://application:pw@127.0.0.1:6543/db');
  });

  test('escapes a password that is not URL-safe', () => {
    expect(seedConnectionString({ APPLICATION_PASSWORD: 'p@ss/word' })).toBe(
      'postgres://application:p%40ss%2Fword@127.0.0.1:5432/bandwich',
    );
  });

  test('SEED_DATABASE_URL replaces the whole connection string', () => {
    expect(
      seedConnectionString({ SEED_DATABASE_URL: 'postgres://x@y/z', POSTGRES_PORT: '1' }),
    ).toBe('postgres://x@y/z');
  });
});
