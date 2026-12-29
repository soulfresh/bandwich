import type { UsersId } from '@bandwich/types';
import { findUserIdByAuthId } from '../generated/users.queries.js';
import type { Queryable } from '../queryable.js';

/**
 * Find the user linked to an identity in the authentication system. Resolves
 * to null when no user has that `auth_id`.
 */
export async function getUserIdForAuthId(
  client: Queryable,
  authId: string,
): Promise<UsersId | null> {
  const [user] = await findUserIdByAuthId.run({ authId }, client);
  return user ? (user.id as UsersId) : null;
}
