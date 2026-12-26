"use client";

import { useEffect, useState } from "react";
import { Columns3, Search } from "lucide-react";

import { DATASETS, type DatasetId } from "@/lib/datasets";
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
  datasetId: DatasetId;
  className?: string;
};

export function SchemaExplorer({ datasetId, className }: SchemaExplorerProps) {
  const [search, setSearch] = useState("");
  const dataset = DATASETS[datasetId];
  useEffect(() => {
    setSearch("");
  }, [datasetId]);
  const visibleFields = dataset.fields.filter((field) =>
    `${field.name} ${field.description}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );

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
            {dataset.fields.length} fields
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] max-w-3xl flex-col gap-0 overflow-hidden rounded-none p-0">
        <DialogHeader className="border-b border-border px-5 py-5 pr-14 text-left">
          <DialogTitle className="text-base font-semibold">
            {dataset.label} schema
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            Fields in the {dataset.tableName} table. Query results can also include
            calculated or renamed columns.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
          <label className="relative mb-4 block">
            <span className="sr-only">Search schema fields</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find a field"
              className="h-10 w-full border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleFields.map((field) => (
              <article
                key={field.name}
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
          {visibleFields.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No fields match that search.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
