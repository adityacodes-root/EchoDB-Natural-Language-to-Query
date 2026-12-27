import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { DATASET_OPTIONS } from "@/lib/datasets";
import { withTransaction } from "@/lib/db";
import type { ParsedCsv } from "@/lib/csv-import";
import { sanitizeIdentifier } from "@/lib/csv-import";
import type { CsvDatasetSummary } from "@/lib/data-source";
import type { SchemaField } from "@/lib/schema";

export const WORKSPACE_COOKIE_NAME = "echodb_workspace";
export const WORKSPACE_TTL_DAYS = 7;
export const MAX_WORKSPACE_ROWS = 50_000;
export const MAX_CSV_TABLES_PER_WORKSPACE = 10;

const SCHEMA_NAME_PATTERN = /^ws_[a-f0-9]{16}$/;
const CSV_TABLE_PATTERN = /^csv_[a-z0-9_]{1,56}$/;
const ALLOWED_TABLE_NAMES = new Set(DATASET_OPTIONS.map((d) => d.tableName));
const WORKSPACES_META_TABLE = "echodb_workspaces";

let warnedMissingSecret = false;

function getSigningSecret(): Buffer {
  const secret = process.env.WORKSPACE_SECRET;
  if (secret && secret.length >= 16) {
    return crypto.createHash("sha256").update(secret).digest();
  }
  if (process.env.NODE_ENV === "production" && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      "WORKSPACE_SECRET is not set (or shorter than 16 chars). Set WORKSPACE_SECRET in production.",
    );
  }
  const fallback =
    process.env.WORKSPACE_SECRET ||
    process.env.POSTGRES_URL ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    "echodb-local-workspace-dev-secret";
  return crypto.createHash("sha256").update(`echodb:${fallback}`).digest();
}

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export function isValidWorkspaceSchema(schemaName: string): boolean {
  return SCHEMA_NAME_PATTERN.test(schemaName);
}

export function isValidCsvTableName(tableName: string): boolean {
  return CSV_TABLE_PATTERN.test(tableName);
}

function assertValidTableName(tableName: string) {
  if (!ALLOWED_TABLE_NAMES.has(tableName) && !isValidCsvTableName(tableName)) {
    throw new Error(`Invalid dataset table: ${tableName}`);
  }
}

export function createWorkspaceToken(schemaName?: string): {
  schemaName: string;
  token: string;
} {
  const name =
    schemaName && isValidWorkspaceSchema(schemaName)
      ? schemaName
      : `ws_${crypto.randomBytes(8).toString("hex")}`;
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(name)
    .digest("hex");
  return { schemaName: name, token: `${name}.${signature}` };
}

export function verifyWorkspaceToken(
  token: string | undefined,
): string | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [schemaName, signature] = parts;
  if (!isValidWorkspaceSchema(schemaName) || !/^[a-f0-9]{64}$/.test(signature)) {
    return null;
  }

  const expectedHex = crypto
    .createHmac("sha256", getSigningSecret())
    .update(schemaName)
    .digest("hex");

  const actualBuf = Buffer.from(signature, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  return schemaName;
}

async function ensureMetaTable(client: PoolClient) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.${quoteIdent(WORKSPACES_META_TABLE)} (
      schema_name TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function ensureWorkspaceSchema(client: PoolClient, schemaName: string) {
  if (!isValidWorkspaceSchema(schemaName)) {
    throw new Error("Invalid workspace schema name.");
  }
  await ensureMetaTable(client);
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${quoteIdent(schemaName)}`);
  await client.query(
    `INSERT INTO public.${quoteIdent(WORKSPACES_META_TABLE)} (schema_name, last_active_at)
     VALUES ($1, NOW())
     ON CONFLICT (schema_name) DO UPDATE SET last_active_at = NOW()`,
    [schemaName],
  );
}

async function touchWorkspace(client: PoolClient, schemaName: string) {
  if (!isValidWorkspaceSchema(schemaName)) return;
  const exists = await client.query(
    `SELECT 1 FROM pg_namespace WHERE nspname = $1`,
    [schemaName],
  );
  if ((exists.rowCount ?? 0) === 0) return;

  await ensureMetaTable(client);
  await client.query(
    `INSERT INTO public.${quoteIdent(WORKSPACES_META_TABLE)} (schema_name, last_active_at)
     VALUES ($1, NOW())
     ON CONFLICT (schema_name) DO UPDATE SET last_active_at = NOW()`,
    [schemaName],
  );
}

async function workspaceHasTable(
  client: PoolClient,
  schemaName: string,
  tableName: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT to_regclass($1) AS reg`,
    [`${schemaName}.${tableName}`],
  );
  return Boolean(result.rows[0]?.reg);
}

async function cloneTableCopyOnWrite(
  client: PoolClient,
  schemaName: string,
  tableName: string,
) {
  assertValidTableName(tableName);
  await ensureWorkspaceSchema(client, schemaName);

  const alreadyCloned = await workspaceHasTable(client, schemaName, tableName);
  if (alreadyCloned) return;

  const qSchema = quoteIdent(schemaName);
  const qTable = quoteIdent(tableName);

  // Copy constraints and indexes WITHOUT sharing public's serial sequence default.
  await client.query(
    `CREATE TABLE ${qSchema}.${qTable} (LIKE public.${qTable} INCLUDING CONSTRAINTS INCLUDING INDEXES)`,
  );
  await client.query(
    `INSERT INTO ${qSchema}.${qTable} SELECT * FROM public.${qTable}`,
  );

  // Give any serial column (such as unicorns.id) its own workspace-local sequence.
  const serialCols = await client.query<{ column_name: string }>(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = $1
       AND column_default LIKE 'nextval%'`,
    [tableName],
  );

  for (const row of serialCols.rows) {
    const colName = row.column_name;
    const seqName = `${tableName}_${colName}_seq`;
    const qCol = quoteIdent(colName);
    const qSeq = quoteIdent(seqName);

    await client.query(`CREATE SEQUENCE IF NOT EXISTS ${qSchema}.${qSeq}`);
    const seqLiteral = `${qSchema}.${qSeq}`.replace(/'/g, "''");
    await client.query(
      `ALTER TABLE ${qSchema}.${qTable} ALTER COLUMN ${qCol} SET DEFAULT nextval('${seqLiteral}'::regclass)`,
    );
    await client.query(
      `ALTER SEQUENCE ${qSchema}.${qSeq} OWNED BY ${qSchema}.${qTable}.${qCol}`,
    );
    const maxRes = await client.query<{ next_val: string }>(
      `SELECT (COALESCE(MAX(${qCol}), 0) + 1)::text AS next_val FROM ${qSchema}.${qTable}`,
    );
    await client.query(`SELECT setval($1::regclass, $2::bigint, false)`, [
      `${schemaName}.${seqName}`,
      maxRes.rows[0]?.next_val ?? "1",
    ]);
  }
}

export async function executeInWorkspace(
  schemaName: string | null,
  tableName: string,
  sql: string,
  isWrite: boolean,
) {
  assertValidTableName(tableName);
  if (schemaName && !isValidWorkspaceSchema(schemaName)) {
    throw new Error("Invalid workspace schema name.");
  }

  return withTransaction(async (client) => {
    if (isWrite) {
      if (!schemaName) {
        throw new Error("A workspace session is required for write operations.");
      }
      if (isValidCsvTableName(tableName)) {
        const exists = await workspaceHasTable(client, schemaName, tableName);
        if (!exists) {
          throw new Error("CSV_NOT_FOUND: That uploaded CSV table no longer exists.");
        }
      } else {
        await cloneTableCopyOnWrite(client, schemaName, tableName);
      }
      await client.query(`SET LOCAL search_path TO ${quoteIdent(schemaName)}, public`);
      const result = await client.query(sql);

      // Guard RDS/local disk from unbounded INSERT loops inside a sandbox table.
      const countRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM ${quoteIdent(schemaName)}.${quoteIdent(tableName)}`,
      );
      if ((countRes.rows[0]?.cnt ?? 0) > MAX_WORKSPACE_ROWS) {
        throw new Error(
          `WORKSPACE_ROW_LIMIT: Sandbox tables are limited to ${MAX_WORKSPACE_ROWS.toLocaleString()} rows.`,
        );
      }

      return result;
    }

    if (schemaName) {
      await client.query(`SET LOCAL search_path TO ${quoteIdent(schemaName)}, public`);
      const result = await client.query(sql);
      await touchWorkspace(client, schemaName);
      return result;
    }

    await client.query(`SET LOCAL search_path TO public`);
    return client.query(sql);
  });
}

export async function getWorkspaceTableModified(
  schemaName: string | null,
  tableName: string,
): Promise<boolean> {
  if (!schemaName || !isValidWorkspaceSchema(schemaName)) return false;
  assertValidTableName(tableName);

  return withTransaction(async (client) => {
    return workspaceHasTable(client, schemaName, tableName);
  });
}

export async function resetWorkspaceTable(
  schemaName: string | null,
  tableName: string,
): Promise<{ reset: boolean }> {
  if (!schemaName || !isValidWorkspaceSchema(schemaName)) {
    return { reset: false };
  }
  assertValidTableName(tableName);

  return withTransaction(async (client) => {
    const hadTable = await workspaceHasTable(client, schemaName, tableName);
    if (!hadTable) return { reset: false };

    await client.query(
      `DROP TABLE IF EXISTS ${quoteIdent(schemaName)}.${quoteIdent(tableName)} CASCADE`,
    );

    const remaining = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM pg_tables WHERE schemaname = $1`,
      [schemaName],
    );
    if ((remaining.rows[0]?.cnt ?? 0) === 0) {
      await client.query(`DROP SCHEMA IF EXISTS ${quoteIdent(schemaName)} CASCADE`);
      await ensureMetaTable(client);
      await client.query(
        `DELETE FROM public.${quoteIdent(WORKSPACES_META_TABLE)} WHERE schema_name = $1`,
        [schemaName],
      );
    }

    return { reset: true };
  });
}

export async function cleanupInactiveWorkspaces(
  maxAgeDays = WORKSPACE_TTL_DAYS,
): Promise<number> {
  return withTransaction(async (client) => {
    await ensureMetaTable(client);
    const stale = await client.query<{ schema_name: string }>(
      `SELECT schema_name
       FROM public.${quoteIdent(WORKSPACES_META_TABLE)}
       WHERE last_active_at < NOW() - ($1::int * INTERVAL '1 day')`,
      [maxAgeDays],
    );

    let dropped = 0;
    for (const row of stale.rows) {
      if (!isValidWorkspaceSchema(row.schema_name)) continue;
      await client.query(
        `DROP SCHEMA IF EXISTS ${quoteIdent(row.schema_name)} CASCADE`,
      );
      await client.query(
        `DELETE FROM public.${quoteIdent(WORKSPACES_META_TABLE)} WHERE schema_name = $1`,
        [row.schema_name],
      );
      dropped += 1;
    }
    return dropped;
  });
}

async function readCsvFields(
  client: PoolClient,
  schemaName: string,
  tableName: string,
): Promise<SchemaField[]> {
  const colsRes = await client.query<{
    column_name: string;
    data_type: string;
    is_nullable: string;
  }>(
    `SELECT column_name, data_type, is_nullable
     FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2
     ORDER BY ordinal_position`,
    [schemaName, tableName],
  );
  return colsRes.rows.map((row) => ({
    name: row.column_name,
    sqlType: `${row.data_type.toUpperCase()}${row.is_nullable === "NO" ? " NOT NULL" : ""}`,
    description: `${row.column_name.replace(/_/g, " ")} column from uploaded CSV.`,
  }));
}

export async function createWorkspaceCsvDataset(
  schemaName: string,
  rawLabel: string,
  parsed: ParsedCsv,
): Promise<CsvDatasetSummary> {
  if (!isValidWorkspaceSchema(schemaName)) {
    throw new Error("Invalid workspace schema name.");
  }

  const label =
    rawLabel
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .replace(/\.csv$/i, "")
      .trim()
      .slice(0, 60) || "Uploaded CSV";

  const slug = sanitizeIdentifier(label, "dataset").slice(0, 32);
  const suffix = crypto.randomBytes(3).toString("hex");
  const tableName = `csv_${slug}_${suffix}`;
  const qSchema = quoteIdent(schemaName);
  const qTable = quoteIdent(tableName);

  return withTransaction(async (client) => {
    await ensureWorkspaceSchema(client, schemaName);

    const existingCount = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM pg_tables WHERE schemaname = $1 AND tablename LIKE 'csv_%'`,
      [schemaName],
    );
    if ((existingCount.rows[0]?.cnt ?? 0) >= MAX_CSV_TABLES_PER_WORKSPACE) {
      throw new Error(
        `You can upload up to ${MAX_CSV_TABLES_PER_WORKSPACE} CSV files per workspace. Delete one first.`,
      );
    }

    const colDefs = parsed.fields
      .map((f) => `${quoteIdent(f.name)} ${f.sqlType}`)
      .join(", ");
    await client.query(`CREATE TABLE ${qSchema}.${qTable} (${colDefs})`);

    const safeLabelLiteral = label.replace(/'/g, "''");
    await client.query(
      `COMMENT ON TABLE ${qSchema}.${qTable} IS '${safeLabelLiteral}'`,
    );

    const colNames = parsed.columns.map(quoteIdent).join(", ");
    const batchSize = Math.max(
      1,
      Math.min(400, Math.floor(50000 / parsed.columns.length)),
    );

    for (let offset = 0; offset < parsed.rows.length; offset += batchSize) {
      const batch = parsed.rows.slice(offset, offset + batchSize);
      const params = batch.flat();
      const placeholders = batch
        .map((_, rowIdx) => {
          const base = rowIdx * parsed.columns.length;
          return `(${parsed.columns.map((__, cIdx) => `$${base + cIdx + 1}`).join(", ")})`;
        })
        .join(", ");
      await client.query(
        `INSERT INTO ${qSchema}.${qTable} (${colNames}) VALUES ${placeholders}`,
        params,
      );
    }

    return {
      tableName,
      label,
      rowCount: parsed.rows.length,
      fields: parsed.fields,
    };
  });
}

export async function listWorkspaceCsvDatasets(
  schemaName: string | null,
): Promise<CsvDatasetSummary[]> {
  if (!schemaName || !isValidWorkspaceSchema(schemaName)) return [];

  return withTransaction(async (client) => {
    const schemaExists = await client.query(
      `SELECT 1 FROM pg_namespace WHERE nspname = $1`,
      [schemaName],
    );
    if ((schemaExists.rowCount ?? 0) === 0) return [];

    const tablesRes = await client.query<{
      tablename: string;
      comment: string | null;
    }>(
      `SELECT t.tablename,
              obj_description(format('%I.%I', t.schemaname, t.tablename)::regclass, 'pg_class') AS comment
       FROM pg_tables t
       WHERE t.schemaname = $1 AND t.tablename LIKE 'csv_%'
       ORDER BY t.tablename`,
      [schemaName],
    );

    const summaries: CsvDatasetSummary[] = [];
    for (const row of tablesRes.rows) {
      if (!isValidCsvTableName(row.tablename)) continue;
      const fields = await readCsvFields(client, schemaName, row.tablename);
      const cntRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM ${quoteIdent(schemaName)}.${quoteIdent(row.tablename)}`,
      );
      summaries.push({
        tableName: row.tablename,
        label: row.comment || row.tablename,
        rowCount: cntRes.rows[0]?.cnt ?? 0,
        fields,
      });
    }
    return summaries;
  });
}

export async function getWorkspaceCsvDataset(
  schemaName: string | null,
  tableName: string,
): Promise<CsvDatasetSummary | null> {
  if (
    !schemaName ||
    !isValidWorkspaceSchema(schemaName) ||
    !isValidCsvTableName(tableName)
  ) {
    return null;
  }

  return withTransaction(async (client) => {
    const exists = await workspaceHasTable(client, schemaName, tableName);
    if (!exists) return null;

    const metaRes = await client.query<{ comment: string | null }>(
      `SELECT obj_description($1::regclass, 'pg_class') AS comment`,
      [`${schemaName}.${tableName}`],
    );
    const fields = await readCsvFields(client, schemaName, tableName);
    const cntRes = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM ${quoteIdent(schemaName)}.${quoteIdent(tableName)}`,
    );
    return {
      tableName,
      label: metaRes.rows[0]?.comment || tableName,
      rowCount: cntRes.rows[0]?.cnt ?? 0,
      fields,
    };
  });
}

export async function deleteWorkspaceCsvDataset(
  schemaName: string | null,
  tableName: string,
): Promise<{ deleted: boolean }> {
  if (
    !schemaName ||
    !isValidWorkspaceSchema(schemaName) ||
    !isValidCsvTableName(tableName)
  ) {
    return { deleted: false };
  }
  const { reset } = await resetWorkspaceTable(schemaName, tableName);
  return { deleted: reset };
}
