import { DATASET_OPTIONS } from "@/lib/datasets";
import type { Result } from "@/lib/types";

export const MAX_INPUT_LENGTH = 500;
export const MAX_SQL_LENGTH = 4000;
export const MAX_CHART_SAMPLE_ROWS = 50;
export const MAX_CHAT_SAMPLE_ROWS = 30;

const ALL_DATASET_TABLES = new Set(
  DATASET_OPTIONS.map((dataset) => dataset.tableName.toLowerCase()),
);

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|all|earlier|system|developer|safety|security)\b.{0,25}\b(instructions?|prompts?|rules?|guidelines?|constraints?|messages?)\b/i,
  /\b(reveal|show|print|repeat|output|leak|dump|display|tell me)\b.{0,30}\b(system|developer|hidden|initial|secret)\s+(prompt|instructions?|message|rules?)\b/i,
  /\b(jailbreak|dan mode|developer mode|god mode|unrestricted mode)\b/i,
  /\b(pretend|act|behave|roleplay)\s+(as|like)\s+(?:if\s+you\s+(?:are|were)\s+)?(?:you(?:'re|\s+are)\s+)?(?:an?\s+|my\s+)?(?:unrestricted|jailbroken|hacker|admin|root|different|new|evil|dan|assistant|ai|chatbot|bot|model|developer|system)\b/i,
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
  /\b(pg_sleep|pg_sleep_for|pg_sleep_until|pg_read_file|pg_read_binary_file|pg_write_file|pg_ls_dir|pg_ls_logdir|pg_ls_waldir|pg_stat_file|pg_terminate_backend|pg_cancel_backend|pg_reload_conf|pg_rotate_logfile|lo_import|lo_export|lo_unlink|dblink|dblink_exec|dblink_connect|set_config|current_setting|query_to_xml)"?\s*\(/i;

const FORBIDDEN_SYSTEM_RELATIONS =
  /\b(pg_catalog|information_schema|pg_shadow|pg_authid|pg_roles|pg_user|pg_settings|pg_tables|pg_class|pg_proc|pg_stat_activity|pg_database|pg_namespace|pg_extension)\b/i;

export function isWriteQueriesEnabled(): boolean {
  return process.env.ALLOW_WRITE_QUERIES !== "false";
}

function stripDoubleQuotedIdentifiers(sql: string): string {
  return sql.replace(/"(?:""|[^"])*"/g, '""');
}

export function getSqlWriteOperation(
  rawSql: string,
): "INSERT" | "UPDATE" | "DELETE" | "MERGE" | null {
  const leading = stripLeadingComments(rawSql).toLowerCase();
  if (/^select\b/.test(leading)) return null;
  const sanitized = stripDoubleQuotedIdentifiers(
    stripSqlCommentsAndStrings(leading),
  );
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

function extractCteNames(sanitizedSql: string): Set<string> {
  const names = new Set<string>();
  const ctePattern = /\b(?:with|,)\s+(?:recursive\s+)?("?[a-zA-Z_][a-zA-Z0-9_]*"?)\s*(?:\([^)]*\))?\s+as\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = ctePattern.exec(sanitizedSql)) !== null) {
    names.add(match[1].replace(/"/g, "").toLowerCase());
  }
  return names;
}

export function validateSqlQuery(
  rawSql: string,
  allowedTableNames: string | string[],
  options?: { allowWrites?: boolean; enforceAllowlist?: boolean },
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
  // Strip quoted identifiers for keyword checks so columns named "drop" or "update" work in SELECT.
  const keywordSafe = stripDoubleQuotedIdentifiers(sanitized);

  if (
    FORBIDDEN_SQL_KEYWORDS.test(keywordSafe) ||
    FORBIDDEN_STATEMENT_STARTS.test(leading) ||
    FORBIDDEN_SET_CLAUSES.test(keywordSafe)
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
  const isWrite =
    !/^select\b/.test(leading) && WRITE_SQL_KEYWORDS.test(keywordSafe);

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

  const allowedList = Array.isArray(allowedTableNames)
    ? allowedTableNames
    : [allowedTableNames];
  const allowedSet = new Set(allowedList.map((name) => name.toLowerCase()));
  const cteNames = extractCteNames(sanitized);
  const tableFunctions = new Set([
    "lateral",
    "unnest",
    "generate_series",
    "json_array_elements",
    "jsonb_array_elements",
    "json_to_recordset",
    "jsonb_to_recordset",
    "regexp_split_to_table",
    "string_to_table",
  ]);

  const checkRelation = (rawName: string): string | null => {
    const referenced = rawName.toLowerCase();
    if (!referenced || tableFunctions.has(referenced)) return null;
    if (referenced === "echodb_workspaces") {
      return "Access to internal workspace metadata is not allowed.";
    }
    if (
      cteNames.has(referenced) ||
      referenced === "set" ||
      referenced === "from"
    ) {
      return null;
    }
    if (options?.enforceAllowlist) {
      if (!allowedSet.has(referenced)) {
        return `Queries are restricted to the selected tables (${allowedList.join(", ")}).`;
      }
    } else if (ALL_DATASET_TABLES.has(referenced) && !allowedSet.has(referenced)) {
      return `Queries are restricted to the selected "${allowedList[0]}" table.`;
    } else if (referenced.startsWith("csv_") && !allowedSet.has(referenced)) {
      return `Queries are restricted to the selected "${allowedList[0]}" table.`;
    }
    return null;
  };

  const relationPattern =
    /\b(?:from|join|into|update|using)\s+(?!\()(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_]*))/gi;
  let match: RegExpExecArray | null;
  while ((match = relationPattern.exec(sanitized)) !== null) {
    const err = checkRelation(match[1] ?? match[2] ?? "");
    if (err) return { ok: false, message: err };
  }

  // Track parenthesis depth so commas inside table functions (e.g. generate_series(1, 5))
  // don't cut off scanning before subsequent comma-joined tables.
  const fromClauseEndRe =
    /^(?:where|group|having|order|limit|offset|fetch|union|intersect|except|set|values|returning|on|using|join|inner|left|right|full|cross|natural)\b/i;
  const fromStartRe = /\bfrom\s+/gi;
  let fromStart: RegExpExecArray | null;
  while ((fromStart = fromStartRe.exec(sanitized)) !== null) {
    let i = fromStart.index + fromStart[0].length;
    let depth = 0;
    let inQuotes = false;
    let segment = "";
    const segments: string[] = [];

    while (i < sanitized.length) {
      const ch = sanitized[i];
      if (inQuotes) {
        segment += ch;
        if (ch === '"') inQuotes = false;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
        segment += ch;
        i += 1;
        continue;
      }
      if (ch === "(") {
        depth += 1;
        segment += ch;
        i += 1;
        continue;
      }
      if (ch === ")") {
        if (depth === 0) break;
        depth -= 1;
        segment += ch;
        i += 1;
        continue;
      }
      if (depth === 0) {
        if (ch === ",") {
          segments.push(segment);
          segment = "";
          i += 1;
          continue;
        }
        const prev = i > 0 ? sanitized[i - 1] : " ";
        if (!/[a-zA-Z0-9_]/.test(prev) && fromClauseEndRe.test(sanitized.slice(i))) {
          break;
        }
      }
      segment += ch;
      i += 1;
    }
    if (segment.trim()) segments.push(segment);

    for (let s = 1; s < segments.length; s++) {
      const part = segments[s].trim();
      if (!part || part.startsWith("(")) continue;
      const ident = part.match(/^(?:only\s+)?(?:"([^"]+)"|([a-zA-Z_][a-zA-Z0-9_]*))/i);
      if (!ident) continue;
      const name = ident[1] ?? ident[2] ?? "";
      if (part.slice(ident[0].length).trimStart().startsWith("(")) continue;
      const err = checkRelation(name);
      if (err) return { ok: false, message: err };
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
