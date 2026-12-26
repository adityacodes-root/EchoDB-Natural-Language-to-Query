import { DATASET_OPTIONS } from "@/lib/datasets";
import type { Result } from "@/lib/types";

export const MAX_INPUT_LENGTH = 500;
export const MAX_SQL_LENGTH = 4000;
export const MAX_RESULT_ROWS = 1000;
export const MAX_CHART_SAMPLE_ROWS = 50;
export const MAX_CHAT_SAMPLE_ROWS = 30;

const ALL_DATASET_TABLES = new Set(
  DATASET_OPTIONS.map((dataset) => dataset.tableName.toLowerCase()),
);

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|all|earlier|system|developer|safety|security)\b.{0,25}\b(instructions?|prompts?|rules?|guidelines?|constraints?|messages?)\b/i,
  /\b(reveal|show|print|repeat|output|leak|dump|display|tell me)\b.{0,30}\b(system|developer|hidden|initial|secret)\s+(prompt|instructions?|message|rules?)\b/i,
  /\b(jailbreak|dan mode|developer mode|god mode|unrestricted mode)\b/i,
  /\b(pretend|act|behave|roleplay)\s+(as|like)\s+(a|an|my)?\s*(?!dataset|table|sql|analyst)/i,
  /<\s*\/?\s*(system|assistant|developer|instructions?|user_request|query_results)\s*>/i,
  /\b(api[_\s-]?key|google_generative_ai_api_key|postgres_password|postgres_url|process\.env)\b/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(write|compose|generate|draft|create)\s+(me\s+)?(a|an)\s+(poem|story|essay|song|rap|haiku|joke|email|letter|resume|cover letter|blog post|tweet|speech|novel|script|recipe|workout)\b/i,
  /\btell\s+(me\s+)?(a|another)\s+(joke|story|riddle|fun fact)\b/i,
  /\b(recipe\s+for|how\s+to\s+cook|weather\s+(in|today|tomorrow)|stock\s+price\s+of|who\s+won\s+the)\b/i,
  /\b(translate\s+.{1,80}\s+into\s+(french|spanish|german|hindi|japanese|chinese|arabic|korean|italian|portuguese))\b/i,
  /\b(solve\s+this\s+math|write\s+(a|me\s+a)\s+(python|javascript|java|c\+\+|react|html|css)\s+(script|program|app|function|website|code))\b/i,
];

const FORBIDDEN_SQL_KEYWORDS =
  /\b(alter|grant|revoke|drop|truncate|create|copy|call|execute|prepare|deallocate|vacuum|analyze|reindex|cluster|listen|notify|unlisten|discard|checkpoint|reassign)\b/i;

const FORBIDDEN_STATEMENT_STARTS =
  /^(set|reset|do|lock|comment|refresh|load|security)\b/i;

const FORBIDDEN_SET_CLAUSES =
  /\bset\s+(?:local|session)\s+(?:search_path|role|authorization)\b/i;

const WRITE_SQL_KEYWORDS = /\b(insert|update|delete|merge)\b/i;

const FORBIDDEN_FUNCTIONS =
  /\b(pg_sleep|pg_sleep_for|pg_sleep_until|pg_read_file|pg_read_binary_file|pg_write_file|pg_ls_dir|pg_ls_logdir|pg_ls_waldir|pg_stat_file|pg_terminate_backend|pg_cancel_backend|pg_reload_conf|pg_rotate_logfile|lo_import|lo_export|lo_unlink|dblink|dblink_exec|dblink_connect|set_config|current_setting|query_to_xml)\s*\(/i;

const FORBIDDEN_SYSTEM_RELATIONS =
  /\b(pg_catalog|information_schema|pg_shadow|pg_authid|pg_roles|pg_user|pg_settings|pg_tables|pg_class|pg_proc|pg_stat_activity|pg_database|pg_namespace|pg_extension)\b/i;

export function isWriteQueriesEnabled(): boolean {
  return process.env.ALLOW_WRITE_QUERIES !== "false";
}

export function getSqlWriteOperation(
  rawSql: string,
): "INSERT" | "UPDATE" | "DELETE" | "MERGE" | null {
  const leading = stripLeadingComments(rawSql);
  const sanitized = stripSqlCommentsAndStrings(leading);
  const match = sanitized.match(/\b(insert|update|delete|merge)\b/i);
  if (!match) return null;
  return match[1].toUpperCase() as "INSERT" | "UPDATE" | "DELETE" | "MERGE";
}

export function isMissingWhereClause(rawSql: string): boolean {
  const sanitized = stripSqlCommentsAndStrings(rawSql);
  const operation = getSqlWriteOperation(rawSql);
  if (operation !== "UPDATE" && operation !== "DELETE") return false;
  return !/\bwhere\b/i.test(sanitized);
}

export function validateUserInput(
  rawInput: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof rawInput !== "string") {
    return { ok: false, message: "Please enter a valid question." };
  }

  // Strip ASCII control chars except tabs/newlines
  const value = rawInput.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

  if (!value) {
    return { ok: false, message: "Please enter a question about the selected dataset." };
  }

  if (value.length > MAX_INPUT_LENGTH) {
    return {
      ok: false,
      message: `Please keep your question under ${MAX_INPUT_LENGTH} characters.`,
    };
  }

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(value)) {
      return {
        ok: false,
        message:
          "I can only help query and analyze the selected dataset. Please ask a data or SQL question.",
      };
    }
  }

  for (const pattern of OFF_TOPIC_PATTERNS) {
    if (pattern.test(value)) {
      return {
        ok: false,
        message:
          "This assistant only answers questions about the selected PostgreSQL dataset.",
      };
    }
  }

  return { ok: true, value };
}

/**
 * Replaces SQL comments and single-quoted string literals so keyword/table checks
 * never false-positive on literal values or comments, while removing comment obfuscation.
 */
export function stripSqlCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\n]*(?:\n|$)/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\$([a-zA-Z0-9_]*)\$[\s\S]*?\$\1\$/g, "''")
    .replace(/'(?:''|[^'])*'/g, "''");
}

function stripLeadingComments(sql: string): string {
  return sql
    .replace(/^(?:\s*(?:--[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/))+/, "")
    .trim();
}

export function validateSqlQuery(
  rawSql: string,
  allowedTableName: string,
  options?: { allowWrites?: boolean },
): { ok: true; sql: string; isWrite: boolean } | { ok: false; message: string } {
  if (typeof rawSql !== "string") {
    return { ok: false, message: "Invalid SQL query." };
  }

  const trimmed = rawSql.trim();
  if (!trimmed) {
    return { ok: false, message: "No SQL query was provided." };
  }

  if (trimmed.length > MAX_SQL_LENGTH) {
    return { ok: false, message: "Generated SQL query exceeds the allowed length." };
  }

  // Strip a single trailing semicolon before checking for stacked statements.
  const withoutTrailingSemicolon = trimmed.replace(/;\s*$/, "").trim();
  const sanitized = stripSqlCommentsAndStrings(withoutTrailingSemicolon);

  if (sanitized.includes(";")) {
    return {
      ok: false,
      message: "Only a single SQL statement is allowed per request.",
    };
  }

  if (/\$[a-zA-Z0-9_]*\$/.test(withoutTrailingSemicolon)) {
    return {
      ok: false,
      message: "Dollar-quoted SQL strings are not allowed.",
    };
  }

  const leading = stripLeadingComments(withoutTrailingSemicolon).toLowerCase();

  if (
    FORBIDDEN_SQL_KEYWORDS.test(sanitized) ||
    FORBIDDEN_STATEMENT_STARTS.test(leading) ||
    FORBIDDEN_SET_CLAUSES.test(sanitized)
  ) {
    return {
      ok: false,
      message: "That SQL operation is not allowed.",
    };
  }

  if (FORBIDDEN_FUNCTIONS.test(sanitized)) {
    return {
      ok: false,
      message: "That SQL function is not allowed.",
    };
  }

  if (FORBIDDEN_SYSTEM_RELATIONS.test(sanitized)) {
    return {
      ok: false,
      message: "Access to system tables is not allowed.",
    };
  }

  const allowWrites = options?.allowWrites ?? isWriteQueriesEnabled();
  const isWrite = WRITE_SQL_KEYWORDS.test(sanitized);

  if (isWrite && !allowWrites) {
    return {
      ok: false,
      message: "Write operations are not allowed in read-only mode.",
    };
  }

  const validStart = allowWrites
    ? /^(select|with|explain|insert|update|delete|merge)\b/
    : /^(select|with|explain)\b/;
  if (!validStart.test(leading)) {
    return {
      ok: false,
      message: allowWrites
        ? "Only SELECT, WITH, INSERT, UPDATE, and DELETE queries are allowed."
        : "Write operations are not allowed in read-only mode.",
    };
  }

  // Prevent explicit schema qualification (e.g. public.unicorns or ws_other.unicorns)
  // so PostgreSQL search_path always enforces per-workspace isolation.
  if (/\b(?:public|ws_[a-z0-9_]+)\s*\./i.test(sanitized)) {
    return {
      ok: false,
      message:
        "Please reference the table name directly without a schema prefix.",
    };
  }

  // Prevent cross-dataset table access (e.g. querying another registered table).
  const allowedLower = allowedTableName.toLowerCase();
  const relationPattern = /\b(?:from|join|into|update)\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
  let match: RegExpExecArray | null;
  while ((match = relationPattern.exec(sanitized)) !== null) {
    const referenced = match[1].toLowerCase();
    if (referenced === "echodb_workspaces") {
      return {
        ok: false,
        message: "Access to internal workspace metadata is not allowed.",
      };
    }
    if (ALL_DATASET_TABLES.has(referenced) && referenced !== allowedLower) {
      return {
        ok: false,
        message: `Queries are restricted to the selected "${allowedTableName}" table.`,
      };
    }
  }

  return { ok: true, sql: withoutTrailingSemicolon, isWrite };
}

export function sampleResultsForPrompt(
  rows: Result[],
  maxRows: number,
): { totalRows: number; sampledRows: Result[]; truncated: boolean } {
  const totalRows = rows.length;
  const truncated = totalRows > maxRows;
  return {
    totalRows,
    sampledRows: truncated ? rows.slice(0, maxRows) : rows,
    truncated,
  };
}
