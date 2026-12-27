import type { DatasetId } from "@/lib/datasets";
import type { SchemaField } from "@/lib/schema";

export type ExternalTableInfo = {
  tableName: string;
  fields: SchemaField[];
  foreignKeys: string[];
};

export type CsvDatasetSummary = {
  tableName: string;
  label: string;
  rowCount: number;
  fields: SchemaField[];
};

export type ActiveSource =
  | { kind: "builtin"; id: DatasetId }
  | { kind: "csv"; tableName: string; label: string; fields: SchemaField[] }
  | {
      kind: "postgres";
      label: string;
      selectedTables: string[];
      tables: ExternalTableInfo[];
      allowWrites: boolean;
    };

export type SourceRef =
  | { kind: "builtin"; id: DatasetId }
  | { kind: "csv"; tableName: string }
  | { kind: "postgres"; selectedTables: string[] };

export function toSourceRef(source: ActiveSource): SourceRef {
  if (source.kind === "builtin") {
    return { kind: "builtin", id: source.id };
  }
  if (source.kind === "csv") {
    return { kind: "csv", tableName: source.tableName };
  }
  return { kind: "postgres", selectedTables: source.selectedTables };
}

export function getSourceFields(source: ActiveSource): SchemaField[] {
  if (source.kind === "csv") {
    return source.fields;
  }
  if (source.kind === "postgres") {
    const selected = new Set(source.selectedTables);
    const tables = source.tables.filter((t) => selected.has(t.tableName));
    if (tables.length === 1) return tables[0].fields;
    return tables.flatMap((t) =>
      t.fields.map((f) => ({
        ...f,
        name: `${t.tableName}.${f.name}`,
      })),
    );
  }
  return [];
}
