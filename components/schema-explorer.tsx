"use client";

import { useEffect, useState } from "react";
import { Columns3, Link2, Search } from "lucide-react";

import { DATASETS, type DatasetId } from "@/lib/datasets";
import type { ActiveSource } from "@/lib/data-source";
import type { SchemaField } from "@/lib/schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type SchemaExplorerProps = {
  datasetId?: DatasetId;
  source?: ActiveSource;
  className?: string;
};

type TableGroup = {
  tableName: string;
  fields: readonly SchemaField[];
  foreignKeys: string[];
};

export function SchemaExplorer({
  datasetId,
  source,
  className,
}: SchemaExplorerProps) {
  const [search, setSearch] = useState("");
  const [activeTable, setActiveTable] = useState<string>("all");

  const builtinDataset =
    source?.kind === "builtin"
      ? DATASETS[source.id]
      : datasetId
        ? DATASETS[datasetId]
        : null;

  const label =
    source?.kind === "builtin"
      ? DATASETS[source.id].label
      : source
        ? source.label
        : datasetId
          ? DATASETS[datasetId].label
          : "Dataset";

  const groups: TableGroup[] = builtinDataset
    ? [
        {
          tableName: builtinDataset.tableName,
          fields: builtinDataset.fields,
          foreignKeys: [],
        },
      ]
    : source?.kind === "csv"
      ? [
          {
            tableName: source.tableName,
            fields: source.fields,
            foreignKeys: [],
          },
        ]
      : source?.kind === "postgres"
        ? source.tables
            .filter((t) => source.selectedTables.includes(t.tableName))
            .map((t) => ({
              tableName: t.tableName,
              fields: t.fields,
              foreignKeys: t.foreignKeys,
            }))
        : [];

  const totalFields = groups.reduce((sum, g) => sum + g.fields.length, 0);
  const allForeignKeys = groups.flatMap((g) => g.foreignKeys);
  const isMultiTable = groups.length > 1;
  const resetKey = groups.map((g) => g.tableName).join(",");

  useEffect(() => {
    setSearch("");
    setActiveTable("all");
  }, [resetKey]);

  const query = search.trim().toLocaleLowerCase();
  const visibleGroups = groups
    .filter((g) => activeTable === "all" || g.tableName === activeTable)
    .map((g) => ({
      ...g,
      fields: g.fields.filter((field) =>
        `${g.tableName} ${field.name} ${field.description} ${field.sqlType}`
          .toLocaleLowerCase()
          .includes(query),
      ),
    }))
    .filter((g) => g.fields.length > 0);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={`h-9 justify-between gap-3 rounded-none border border-border px-3 text-xs ${className ?? ""}`}
        >
          <span className="inline-flex items-center gap-2">
            <Columns3 className="h-4 w-4" aria-hidden="true" />
            Explore schema
          </span>
          <span className="font-mono text-muted-foreground">
            {isMultiTable
              ? `${groups.length} tables · ${totalFields} fields`
              : `${totalFields} fields`}
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[88dvh] w-[calc(100vw-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-none p-0 sm:w-full">
        <DialogHeader className="border-b border-border px-5 py-5 pr-14 text-left">
          <DialogTitle className="text-base font-semibold">
            {label} schema
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            {isMultiTable
              ? `${groups.length} active tables (${totalFields} fields). Query results can join across these tables.`
              : `Fields in ${groups[0]?.tableName ?? "table"}. Query results can also include calculated or renamed columns.`}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
          {allForeignKeys.length > 0 && (
            <div className="mb-4 border border-border bg-background p-3">
              <p className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                <Link2 className="h-3 w-3" aria-hidden="true" />
                Relationships
              </p>
              <div className="flex flex-wrap gap-2">
                {allForeignKeys.map((fk) => (
                  <code
                    key={fk}
                    className="border border-border bg-popover px-2 py-1 font-mono text-[11px] text-foreground"
                  >
                    {fk.replace("->", "→")}
                  </code>
                ))}
              </div>
            </div>
          )}

          {isMultiTable && (
            <div
              className="mb-3 flex flex-nowrap gap-1.5 overflow-x-auto border-b border-border pb-3 sm:flex-wrap"
              role="group"
              aria-label="Filter by table"
            >
              <button
                type="button"
                aria-pressed={activeTable === "all"}
                onClick={() => setActiveTable("all")}
                className={`shrink-0 whitespace-nowrap border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                  activeTable === "all"
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                All tables ({groups.length})
              </button>
              {groups.map((group) => (
                <button
                  key={group.tableName}
                  type="button"
                  aria-pressed={activeTable === group.tableName}
                  onClick={() => setActiveTable(group.tableName)}
                  className={`shrink-0 whitespace-nowrap border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    activeTable === group.tableName
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {group.tableName}
                </button>
              ))}
            </div>
          )}

          <label className="relative mb-4 block">
            <span className="sr-only">Search schema fields</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={isMultiTable ? "Find a table or field" : "Find a field"}
              className="h-10 w-full border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>

          <div className="space-y-6">
            {visibleGroups.map((group) => (
              <section key={group.tableName}>
                {isMultiTable && (
                  <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-border pb-1.5">
                    <h3 className="font-mono text-xs font-semibold text-foreground">
                      {group.tableName}
                    </h3>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {group.fields.length}{" "}
                      {group.fields.length === 1 ? "field" : "fields"}
                    </span>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {group.fields.map((field) => (
                    <article
                      key={`${group.tableName}.${field.name}`}
                      className="min-w-0 border border-border bg-background p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="text-sm font-semibold text-foreground">
                          {field.name}
                        </code>
                        <span className="max-w-full break-all bg-muted px-2 py-1 font-mono text-[10px] leading-4 text-muted-foreground">
                          {field.sqlType}
                        </span>
                      </div>
                      <p className="mt-3 text-xs leading-5 text-muted-foreground">
                        {field.description}
                      </p>
                      {field.example && (
                        <div className="mt-3 border-t border-border pt-3">
                          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                            Example
                          </p>
                          <p className="mt-1 break-words font-mono text-xs leading-5 text-foreground">
                            {field.example}
                          </p>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {visibleGroups.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No fields match that search.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
