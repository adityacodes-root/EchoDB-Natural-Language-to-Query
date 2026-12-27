import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { Pool } from "pg";
import { parseIntoClientConfig } from "pg-connection-string";
import type { ExternalTableInfo } from "@/lib/data-source";
import type { SchemaField } from "@/lib/schema";

export const BYODB_COOKIE_NAME = "echodb_byodb";
export const BYODB_TTL_SECONDS = 60 * 60 * 24;
const MAX_EXTERNAL_TABLES = 100;
const MAX_EXTERNAL_COLS_PER_TABLE = 60;
const MAX_POOLS = 15;
const POOL_IDLE_EVICT_MS = 5 * 60_000;
const SCHEMA_CACHE_TTL_MS = 60_000;

export type ExternalConnectionConfig = {
  url: string;
  label: string;
  allowWrites: boolean;
  ssl: boolean;
  sslRejectUnauthorized: boolean;
};

type CachedPool = {
  pool: Pool;
  lastUsed: number;
};

type CachedSchema = {
  tables: ExternalTableInfo[];
  expiresAt: number;
};

const poolCache = new Map<string, CachedPool>();
const schemaCache = new Map<string, CachedSchema>();

function getEncryptionKey(): Buffer {
  const secret =
    process.env.WORKSPACE_SECRET ||
    process.env.POSTGRES_URL ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    "echodb-local-workspace-dev-secret";
  return crypto.createHash("sha256").update(`echodb-byodb:${secret}`).digest();
}

export function encryptExternalConfig(config: ExternalConnectionConfig): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const payload = Buffer.from(JSON.stringify(config), "utf8");
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptExternalConfig(
  token: string | undefined,
): ExternalConnectionConfig | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, "base64url");
    const authTag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    if (iv.length !== 12 || authTag.length !== 16) return null;

    const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as ExternalConnectionConfig;
    if (!parsed || typeof parsed.url !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().trim();
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local & AWS IMDS
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // ULA
    if (ip.startsWith("fe8") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) {
      return true; // Link-local
    }
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateOrReservedIp(mapped[1]);
    return false;
  }

  return true;
}

export async function validateExternalPostgresUrl(rawUrl: string): Promise<{
  url: string;
  label: string;
  hostname: string;
}> {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("Please enter a PostgreSQL connection URL.");
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid connection URL format.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("Only postgresql:// connection URLs are supported.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    throw new Error("Connection URL must include a hostname.");
  }

  const allowLocal = process.env.ALLOW_LOCAL_BYODB === "true";
  if (!allowLocal) {
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal")
    ) {
      throw new Error("Local or internal database hosts are not allowed.");
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrReservedIp(hostname)) {
        throw new Error("Private or reserved IP addresses are not allowed.");
      }
    } else {
      let addresses;
      try {
        addresses = await dns.lookup(hostname, { all: true });
      } catch {
        throw new Error("Could not resolve the database hostname.");
      }
      if (!addresses.length) {
        throw new Error("Could not resolve the database hostname.");
      }
      for (const addr of addresses) {
        if (isPrivateOrReservedIp(addr.address)) {
          throw new Error("Database host resolves to a private or reserved IP address.");
        }
      }
    }
  }

  const dbName = parsed.pathname.replace(/^\//, "") || "database";
  const label = `${dbName} (${hostname})`;

  return { url: parsed.toString(), label, hostname };
}

function getPoolKey(config: ExternalConnectionConfig): string {
  return crypto
    .createHash("sha256")
    .update(`${config.url}|${config.ssl}|${config.sslRejectUnauthorized}`)
    .digest("hex");
}

function evictStalePools() {
  const cutoff = Date.now() - POOL_IDLE_EVICT_MS;
  poolCache.forEach((entry, key) => {
    if (entry.lastUsed < cutoff) {
      poolCache.delete(key);
      void entry.pool.end().catch(() => {});
    }
  });
  while (poolCache.size >= MAX_POOLS) {
    const oldestKey = poolCache.keys().next().value;
    if (!oldestKey) break;
    const entry = poolCache.get(oldestKey);
    poolCache.delete(oldestKey);
    if (entry) void entry.pool.end().catch(() => {});
  }
}

async function getExternalPool(config: ExternalConnectionConfig): Promise<Pool> {
  const key = getPoolKey(config);
  const existing = poolCache.get(key);
  if (existing) {
    existing.lastUsed = Date.now();
    return existing.pool;
  }

  await validateExternalPostgresUrl(config.url);
  evictStalePools();

  const parsedConfig = parseIntoClientConfig(config.url);
  const pool = new Pool({
    ...parsedConfig,
    max: 2,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 5000,
    query_timeout: 6000,
    ssl: config.ssl
      ? { rejectUnauthorized: config.sslRejectUnauthorized }
      : undefined,
  });

  pool.on("error", (err) => {
    console.warn("External pool idle error:", err.message);
    poolCache.delete(key);
    schemaCache.delete(key);
  });

  poolCache.set(key, { pool, lastUsed: Date.now() });
  return pool;
}

export async function closeExternalPool(config: ExternalConnectionConfig | null) {
  if (!config) return;
  const key = getPoolKey(config);
  schemaCache.delete(key);
  const entry = poolCache.get(key);
  if (entry) {
    poolCache.delete(key);
    await entry.pool.end().catch(() => {});
  }
}

export async function introspectExternalDatabase(
  config: ExternalConnectionConfig,
  options?: { bypassCache?: boolean },
): Promise<ExternalTableInfo[]> {
  const key = getPoolKey(config);
  if (!options?.bypassCache) {
    const cached = schemaCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.tables;
    }
  }

  const pool = await getExternalPool(config);
  const client = await pool.connect();

  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = 5000");

    const colsRes = await client.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(
      `SELECT c.table_name, c.column_name, c.data_type, c.is_nullable
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name
       WHERE c.table_schema = 'public'
         AND t.table_type IN ('BASE TABLE', 'VIEW')
       ORDER BY c.table_name, c.ordinal_position`,
    );

    const fkRes = await client.query<{
      table_name: string;
      column_name: string;
      foreign_table_name: string;
      foreign_column_name: string;
    }>(
      `SELECT
         tc.table_name,
         kcu.column_name,
         ccu.table_name AS foreign_table_name,
         ccu.column_name AS foreign_column_name
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
       JOIN information_schema.constraint_column_usage ccu
         ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
       WHERE tc.constraint_type = 'FOREIGN KEY'
         AND tc.table_schema = 'public'`,
    );

    await client.query("COMMIT");

    const tableMap = new Map<string, { fields: SchemaField[]; foreignKeys: string[] }>();

    for (const row of colsRes.rows) {
      let entry = tableMap.get(row.table_name);
      if (!entry) {
        if (tableMap.size >= MAX_EXTERNAL_TABLES) continue;
        entry = { fields: [], foreignKeys: [] };
        tableMap.set(row.table_name, entry);
      }
      if (entry.fields.length >= MAX_EXTERNAL_COLS_PER_TABLE) continue;

      const sqlType = `${row.data_type.toUpperCase()}${row.is_nullable === "NO" ? " NOT NULL" : ""}`;
      entry.fields.push({
        name: row.column_name,
        sqlType,
        description: `${row.column_name.replace(/_/g, " ")} column in ${row.table_name}.`,
      });
    }

    for (const fk of fkRes.rows) {
      const entry = tableMap.get(fk.table_name);
      if (!entry) continue;
      entry.foreignKeys.push(
        `${fk.table_name}.${fk.column_name} -> ${fk.foreign_table_name}.${fk.foreign_column_name}`,
      );
    }

    const tables = Array.from(tableMap.entries()).map(([tableName, entry]) => ({
      tableName,
      fields: entry.fields,
      foreignKeys: entry.foreignKeys,
    }));

    schemaCache.set(key, {
      tables,
      expiresAt: Date.now() + SCHEMA_CACHE_TTL_MS,
    });

    return tables;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function executeOnExternalDatabase(
  config: ExternalConnectionConfig,
  sql: string,
  isWrite: boolean,
) {
  const pool = await getExternalPool(config);
  const client = await pool.connect();

  try {
    const readOnly = !isWrite || !config.allowWrites;
    await client.query(readOnly ? "BEGIN READ ONLY" : "BEGIN");
    await client.query("SET LOCAL statement_timeout = 5000");
    await client.query("SET LOCAL search_path TO public");
    const result = await client.query(sql);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
