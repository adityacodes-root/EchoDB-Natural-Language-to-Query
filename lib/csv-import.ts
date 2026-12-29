import type { SchemaField } from "@/lib/schema";

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 25_000;
export const MAX_CSV_COLUMNS = 60;

export type ParsedCsv = {
  headers: string[];
  columns: string[];
  fields: SchemaField[];
  rows: Array<Array<string | number | boolean | null>>;
};

export function sanitizeIdentifier(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/^\uFEFF/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);

  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `c_${cleaned}` : cleaned;
}

/**
 * Minimal RFC-4180 CSV parser supporting quoted fields, escaped quotes (""),
 * embedded newlines/commas, CRLF/LF, and UTF-8 BOM without external dependencies.
 */
export function parseCsvText(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteStartRow = 1;
  let lineRow = 1;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") lineRow += 1;
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      quoteStartRow = lineRow;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      lineRow += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error(
      `CSV contains an unclosed quoted value starting around row ${quoteStartRow}.`,
    );
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) {
      rows.push(row);
    }
  }

  return rows;
}

const MISSING_TOKENS = new Set(["", "na", "n/a", "null", "none", "nan"]);
const INT_RE = /^[-+]?\d+$/;
const FLOAT_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

function inferColumnType(samples: string[]): {
  sqlType: string;
  parse: (value: string) => string | number | boolean | null;
} {
  const nonEmpty = samples
    .map((v) => v.trim())
    .filter((v) => !MISSING_TOKENS.has(v.toLowerCase()));

  if (nonEmpty.length === 0) {
    return {
      sqlType: "TEXT",
      parse: (v) => (v.trim() === "" ? null : v.trim()),
    };
  }

  const allBool = nonEmpty.every((v) =>
    ["true", "false", "yes", "no"].includes(v.toLowerCase()),
  );
  if (allBool) {
    return {
      sqlType: "BOOLEAN",
      parse: (v) => {
        const low = v.trim().toLowerCase();
        if (MISSING_TOKENS.has(low)) return null;
        return low === "true" || low === "yes";
      },
    };
  }

  const hasLeadingZeros = nonEmpty.some((v) => /^[-+]?0\d+$/.test(v));
  const allInt = nonEmpty.every((v) => INT_RE.test(v.replace(/,/g, "")));
  if (allInt && !hasLeadingZeros) {
    const fitsInt32 = nonEmpty.every((v) => {
      const n = Number(v.replace(/,/g, ""));
      return Number.isSafeInteger(n) && n >= -2147483648 && n <= 2147483647;
    });
    const fitsSafeBigInt = nonEmpty.every((v) =>
      Number.isSafeInteger(Number(v.replace(/,/g, ""))),
    );
    if (fitsSafeBigInt) {
      return {
        sqlType: fitsInt32 ? "INTEGER" : "BIGINT",
        parse: (v) => {
          const t = v.trim();
          if (MISSING_TOKENS.has(t.toLowerCase())) return null;
          return Number(t.replace(/,/g, ""));
        },
      };
    }
  }

  const allFloat = nonEmpty.every((v) => {
    const norm = v.replace(/,/g, "");
    return FLOAT_RE.test(norm) && Number.isFinite(Number(norm));
  });
  if (allFloat && !hasLeadingZeros) {
    return {
      sqlType: "DOUBLE PRECISION",
      parse: (v) => {
        const t = v.trim();
        if (MISSING_TOKENS.has(t.toLowerCase())) return null;
        return Number(t.replace(/,/g, ""));
      },
    };
  }

  const allDate = nonEmpty.every(
    (v) => ISO_DATE_RE.test(v) && !Number.isNaN(Date.parse(v)),
  );
  if (allDate) {
    return {
      sqlType: "DATE",
      parse: (v) => {
        const t = v.trim();
        return MISSING_TOKENS.has(t.toLowerCase()) ? null : t;
      },
    };
  }

  const allTs = nonEmpty.every(
    (v) => ISO_TS_RE.test(v) && !Number.isNaN(Date.parse(v)),
  );
  if (allTs) {
    return {
      sqlType: "TIMESTAMPTZ",
      parse: (v) => {
        const t = v.trim();
        return MISSING_TOKENS.has(t.toLowerCase()) ? null : t;
      },
    };
  }

  return {
    sqlType: "TEXT",
    parse: (v) => {
      const t = v.trim();
      return t === "" || t.toLowerCase() === "null" ? null : t;
    },
  };
}

function makeUniqueColumns(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((header, index) => {
    const base = sanitizeIdentifier(header, `col_${index + 1}`);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

export function parseAndInferCsv(text: string): ParsedCsv {
  const allRows = parseCsvText(text);
  if (allRows.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = allRows[0];
  if (headers.length === 1) {
    const header = headers[0] ?? "";
    if (header.includes("\t")) {
      throw new Error(
        "This file appears to be tab-separated. Please export it as a comma-separated (.csv) file.",
      );
    }
    if (header.includes(";")) {
      throw new Error(
        "This file appears to be semicolon-separated. Please export it as a comma-separated (.csv) file.",
      );
    }
  }
  if (headers.length > MAX_CSV_COLUMNS) {
    throw new Error(`CSV cannot exceed ${MAX_CSV_COLUMNS} columns.`);
  }

  const dataRows = allRows.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new Error(`CSV cannot exceed ${MAX_CSV_ROWS.toLocaleString()} rows.`);
  }

  const expectedCols = headers.length;
  for (let i = 0; i < dataRows.length; i++) {
    if (dataRows[i].length !== expectedCols) {
      throw new Error(
        `Row ${i + 2} has ${dataRows[i].length} columns, expected ${expectedCols}. Check for unquoted commas or missing values.`,
      );
    }
  }

  const columns = makeUniqueColumns(headers);
  const typeDefs = columns.map((_, colIdx) => {
    const colSamples = dataRows.map((r) => r[colIdx] ?? "");
    return inferColumnType(colSamples);
  });

  const fields: SchemaField[] = columns.map((name, idx) => {
    const example = dataRows
      .map((r) => (r[idx] ?? "").trim())
      .find((v) => v !== "" && !MISSING_TOKENS.has(v.toLowerCase()));
    return {
      name,
      sourceColumn: headers[idx]?.trim() || name,
      sqlType: typeDefs[idx].sqlType,
      description: `${(headers[idx]?.trim() || name).replace(/_/g, " ")} column from uploaded CSV.`,
      ...(example ? { example: example.slice(0, 60) } : {}),
    };
  });

  const rows = dataRows.map((r) =>
    columns.map((_, colIdx) => typeDefs[colIdx].parse(r[colIdx] ?? "")),
  );

  return { headers, columns, fields, rows };
}
