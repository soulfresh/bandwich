import type pg from 'pg';
import type { AuthUserRow } from './auth-users.ts';

/** Every user who has signed up, for filling the Auth emulator. Dev only. */
export async function listAuthUsers(client: pg.ClientBase): Promise<AuthUserRow[]> {
  const result = await client.query<AuthUserRow>(`
    SELECT auth_id, email, first_name, last_name
    FROM users
    WHERE auth_id IS NOT NULL
    ORDER BY id
  `);
  return result.rows;
}
