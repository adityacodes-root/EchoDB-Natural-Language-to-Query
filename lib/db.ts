import { Pool, PoolClient } from 'pg';
import { parseIntoClientConfig } from 'pg-connection-string';

const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
const basePoolOptions = {
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30_000,
  statement_timeout: 5000,
  query_timeout: 6000,
};

const sslConfig =
  process.env.POSTGRES_SSL === 'true'
    ? { rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED !== 'false' }
    : undefined;

const pool = new Pool(
  connectionString
    ? {
        ...basePoolOptions,
        ...parseIntoClientConfig(connectionString),
        ...(process.env.POSTGRES_PASSWORD
          ? { password: process.env.POSTGRES_PASSWORD }
          : {}),
        ...(sslConfig ? { ssl: sslConfig } : {}),
      }
    : {
        ...basePoolOptions,
        user: process.env.POSTGRES_USER,
        host: process.env.POSTGRES_HOST || 'localhost',
        database: process.env.POSTGRES_DATABASE || 'echodb',
        password: process.env.POSTGRES_PASSWORD,
        port: Number(process.env.POSTGRES_PORT || 5432),
        ...(sslConfig ? { ssl: sslConfig } : {}),
      },
);

export async function executeQuery(text: string, params?: any[]) {
  try {
    const result = await pool.query(text, params);
    return result;
  } catch (error) {
    console.error('Error executing query:', error);
    throw error;
  }
}

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Failed to roll back the database transaction:', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
