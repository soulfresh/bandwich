/**
 * What a query function needs from a connection. A pg `Pool`, `Client` or
 * `PoolClient` satisfies it, so the caller decides whether a query runs on
 * its own or inside a transaction.
 */
export interface Queryable {
  query(text: string, values: unknown[]): Promise<{ rows: unknown[]; rowCount: number }>;
}
