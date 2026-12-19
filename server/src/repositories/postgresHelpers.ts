import type { PoolClient } from 'pg';
import { getDbPool } from '../database/pool';

/**
 * Executes a callback inside a PostgreSQL transaction scoped to `app.viewer_id`
 * so Row-Level Security policies enforce defense-in-depth on every query.
 */
export async function withViewerTransaction<T>(
  viewerId: string | null,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const pool = getDbPool();
  if (!pool) {
    throw new Error('PostgreSQL pool unavailable: DATABASE_URL is not configured.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (viewerId) {
      await client.query("SELECT set_config('app.viewer_id', $1, true)", [viewerId]);
    } else {
      await client.query("SELECT set_config('app.viewer_id', '', true)");
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureSupabaseProfileRow(params: {
  authUserId: string;
  username: string;
  displayName: string;
}): Promise<void> {
  await withViewerTransaction(params.authUserId, async (client) => {
    await client.query(
      `
      INSERT INTO profiles (id, auth_user_id, username, display_name)
      VALUES ($1, $1, $2, $3)
      ON CONFLICT (auth_user_id) DO NOTHING;
      `,
      [params.authUserId, params.username, params.displayName],
    );
  });
}
