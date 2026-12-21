import pg from 'pg';

const { Pool } = pg;

let pool;
let schemaReady;

export function hasDatabaseUrl() {
  return Boolean(process.env.DATABASE_URL);
}

function sslConfig(connectionString) {
  if (!connectionString) return undefined;
  if (/localhost|127\.0\.0\.1/.test(connectionString)) return false;
  if (connectionString.includes('sslmode=disable')) return false;
  return { rejectUnauthorized: false };
}

export function getPool() {
  if (!hasDatabaseUrl()) {
    throw new Error('DATABASE_URL is not configured.');
  }
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: sslConfig(process.env.DATABASE_URL),
      max: 1,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return pool;
}

export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(`
        CREATE TABLE IF NOT EXISTS ttt_queue (
          player_id TEXT PRIMARY KEY,
          token TEXT NOT NULL,
          display_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'waiting',
          match_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS ttt_queue_waiting_idx
          ON ttt_queue (status, created_at);

        CREATE TABLE IF NOT EXISTS ttt_matches (
          id TEXT PRIMARY KEY,
          player_x_id TEXT NOT NULL,
          player_o_id TEXT NOT NULL,
          player_x_token TEXT NOT NULL,
          player_o_token TEXT NOT NULL,
          player_x_name TEXT NOT NULL,
          player_o_name TEXT NOT NULL,
          board JSONB NOT NULL,
          turn TEXT NOT NULL DEFAULT 'X',
          status TEXT NOT NULL DEFAULT 'playing',
          winner TEXT,
          winning_line JSONB,
          result_reason TEXT,
          x_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          o_last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          ended_at TIMESTAMPTZ
        );
      `)
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  await schemaReady;
}

export async function withTransaction(work) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback failures and surface the original error.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    schemaReady = null;
  }
}
