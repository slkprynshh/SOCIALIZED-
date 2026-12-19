import { Pool } from 'pg';
import { hasPostgres, serverEnv } from '../config/env';

let pool: Pool | null = null;

export function getDbPool(): Pool | null {
  if (!hasPostgres) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: serverEnv.DATABASE_URL,
      max: 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return pool;
}

export async function checkDbHealth(): Promise<{ connected: boolean; mode: 'postgres' | 'in-memory-dev' }> {
  const activePool = getDbPool();
  if (!activePool) {
    return { connected: false, mode: 'in-memory-dev' };
  }
  try {
    await activePool.query('SELECT 1');
    return { connected: true, mode: 'postgres' };
  } catch {
    return { connected: false, mode: 'postgres' };
  }
}

export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
