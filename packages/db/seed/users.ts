import type { Users, UsersInitializer } from '@bandwich/types';
import type pg from 'pg';

/**
 * Insert the given users into the database.
 *
 * @param client The client used to perform the query.
 * @param users The list of users (without DB generated colummns)
 *
 * @returns Unordered users. There is no guarantee of the order of returned
 * users. If you need them ordered, then you should match them using the
 * `email` but ensure that your match is case-insensitive as the backend
 * results will have been lower cased per the DB's requirements.
 */
export async function insertUsers(
  client: pg.ClientBase,
  users: UsersInitializer[],
): Promise<Users[]> {
  const query = `
    INSERT INTO users (
      first_name, 
      last_name, 
      email, 
      auth_id
    )
    SELECT * FROM UNNEST ($1::text[], $2::text[], $3::text[], $4::text[])
    RETURNING *
  `;

  const result = await client.query<Users>(query, [
    users.map((u) => u.first_name),
    users.map((u) => u.last_name),
    users.map((u) => u.email),
    users.map((u) => u.auth_id),
  ]);

  return result.rows;
}
