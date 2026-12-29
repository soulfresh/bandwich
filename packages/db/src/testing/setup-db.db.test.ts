import { newUserFactory } from '@bandwich/fixtures';
import type { ClientBase } from 'pg';
import { insertUsers } from '../../seed/users.ts';
import { setupDB } from './setup-db.js';

const currentUser = async (client: ClientBase) =>
  (await client.query<{ current_user: string }>('SELECT current_user')).rows[0]?.current_user;

const countUsers = async (client: ClientBase) =>
  (await client.query<{ n: number }>('SELECT count(*)::int AS n FROM users')).rows[0]?.n;

describe('setupDB', () => {
  it('should seed as `owner`, run the test as `application`, and pass it the seeded value', async () => {
    const runTest = setupDB(currentUser);
    const roles: unknown[] = [];
    await runTest(async (client, seededBy) => {
      roles.push(seededBy, await currentUser(client));
    });
    expect(roles).toEqual(['owner', 'application']);
  });

  it('should leave no rows behind, whether the test passes or fails', async () => {
    const seeded = setupDB((client) => insertUsers(client, [newUserFactory.build()]));
    const empty = setupDB(async () => undefined);
    const addAnother = async (client: ClientBase) => {
      await insertUsers(client, [newUserFactory.build()]);
      expect(await countUsers(client)).toBe(2);
    };

    await seeded(addAnother);
    await expect(
      seeded(async (client) => {
        await addAnother(client);
        throw new Error('test failed');
      }),
    ).rejects.toThrow('test failed');

    await empty(async (client) => {
      expect(await countUsers(client)).toBe(0);
    });
  });
});
