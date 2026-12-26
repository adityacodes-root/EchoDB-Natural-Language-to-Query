import { Pool } from 'pg';
import { parseIntoClientConfig } from 'pg-connection-string';

const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
const pool = new Pool(
  connectionString
    ? {
        ...parseIntoClientConfig(connectionString),
        ...(process.env.POSTGRES_PASSWORD
          ? { password: process.env.POSTGRES_PASSWORD }
          : {}),
      }
    : {
        user: process.env.POSTGRES_USER,
        host: process.env.POSTGRES_HOST || 'localhost',
        database: process.env.POSTGRES_DATABASE || 'echodb',
        password: process.env.POSTGRES_PASSWORD,
        port: Number(process.env.POSTGRES_PORT || 5432),
      },
);

export async function query(text: string, params?: any[]) {
  try {
    const result = await pool.query(text, params);
    return result.rows;
  } catch (error) {
    console.error('Error executing query:', error);
    throw error;
  }
}

export async function executeQuery(text: string, params?: any[]) {
  try {
    const result = await pool.query(text, params);
    return result;
  } catch (error) {
    console.error('Error executing query:', error);
    throw error;
  }
}

export async function closePool() {
  await pool.end();
}
