import { insertUsers } from '../../seed/users.js';
import { setupDB } from '../testing/setup-db.js';
import { getUserIdForAuthId } from './users.js';
import { newUserFactory } from '@bandwich/fixtures';

describe('getUserIdForAuthId', () => {
  it('should resolve to the id of the matching user', async () => {
    const runTest = setupDB(
      async (client) =>
        await insertUsers(client, [
          newUserFactory.build({ auth_id: 'auth-1' }),
          newUserFactory.build({ auth_id: 'auth-2' }),
          newUserFactory.build({ auth_id: null }),
        ]),
    );

    await runTest(async (client, seededUsers) => {
      const userId = await getUserIdForAuthId(client, 'auth-2');
      const actualUser = seededUsers.find((u) => u.auth_id === 'auth-2');

      expect(userId).toBe(actualUser?.id);
    });
  });

  it('should resolve to null when no user match is found', async () => {
    const runTest = setupDB(
      async (client) =>
        await insertUsers(client, [
          newUserFactory.build({ auth_id: null }),
          newUserFactory.build({ auth_id: 'auth-1' }),
        ]),
    );

    await runTest(async (client) => {
      const userId = await getUserIdForAuthId(client, 'auth-2');
      expect(userId).toBeNull();
    });
  });
});
