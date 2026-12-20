import type { Users, UsersInitializer } from '@bandwich/types';
import type pg from 'pg';

/**
 * HUMAN-OWNED (see CLAUDE.md and .claude/skills/db-boundary). The insert
 * path for seeding users: the SQL, how rows are batched (one statement per
 * row, a multi-row INSERT, COPY, ...), what is returned, and what happens on
 * a duplicate email or a second seed run. Change the signature if your
 * design needs a different one; index.ts is the only caller.
 */
export async function insertUsers(
  _client: pg.ClientBase,
  _users: UsersInitializer[],
): Promise<Users[]> {
  throw new Error('insertUsers is not implemented yet: packages/db/seed/users.ts');
}
