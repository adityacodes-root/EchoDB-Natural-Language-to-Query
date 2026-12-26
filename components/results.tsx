"use client";

import { useState } from "react";
import {
  BarChart3,
  Check,
  Clipboard,
  Download,
  Table2,
} from "lucide-react";
import { Config, Result } from "@/lib/types";
import { DynamicChart } from "./dynamic-chart";
import { toast } from "sonner";

interface ResultsProps {
  results: Result[];
  chartConfig: Config | null;
  chartLoading: boolean;
  chartError: string | null;
  columns: string[];
}

const formatValue = (column: string, value: string | number) => {
  if (value === null || value === undefined) return "—";
  if (column === "valuation" && Number.isFinite(Number(value))) {
    return `$${Number(value).toFixed(1)}B`;
  }
  return String(value);
};

const csvCell = (value: string | number | undefined) =>
  `"${String(value ?? "").replace(/"/g, '""')}"`;

export function Results({
  results,
  chartConfig,
  chartLoading,
  chartError,
  columns,
}: ResultsProps) {
  const [viewMode, setViewMode] = useState<"table" | "chart">("table");
  const [copied, setCopied] = useState(false);

  const exportResults = (format: "csv" | "json") => {
    const content =
      format === "csv"
        ? [
            columns.map(csvCell).join(","),
            ...results.map((row) =>
              columns.map((column) => csvCell(row[column])).join(","),
            ),
          ].join("\r\n")
        : JSON.stringify(results, null, 2);
    const mimeType =
      format === "csv" ? "text/csv;charset=utf-8;" : "application/json";
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `echodb-results.${format}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const copyRows = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(results, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy the query results.");
    }
  };

  return (
    <section
      className="mt-8 overflow-hidden border-y border-border bg-popover"
      aria-label="Query results"
    >
      <div className="flex flex-col gap-4 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <p className="font-serif text-xl tracking-tight">Result set</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {results.length.toLocaleString()}{" "}
            {results.length === 1 ? "row" : "rows"} · {columns.length}{" "}
            {columns.length === 1 ? "field" : "fields"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex border-b border-border"
            role="group"
            aria-label="Result view"
          >
            <button
              type="button"
              aria-pressed={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={`inline-flex h-9 items-center gap-2 border-b-2 px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                viewMode === "table"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              Table
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "chart"}
              disabled={!chartConfig && !chartLoading && !chartError}
              onClick={() => setViewMode("chart")}
              className={`inline-flex h-9 items-center gap-2 border-b-2 px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${
                viewMode === "chart"
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Chart
            </button>
          </div>
          <div className="hidden h-6 w-px bg-border sm:block" />
          <button
            type="button"
            onClick={() => exportResults("csv")}
            className="inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Download results as CSV"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportResults("json")}
            className="inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Download results as JSON"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {viewMode === "chart" ? (
        <div className="p-4 sm:p-6">
          {chartLoading ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Preparing a chart from these results…
            </p>
          ) : chartError ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              The table is ready, but a chart could not be prepared: {chartError}
            </p>
          ) : chartConfig ? (
            <DynamicChart chartData={results} chartConfig={chartConfig} />
          ) : null}
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <caption className="sr-only">
              Results from the generated database query
            </caption>
            <thead className="bg-background">
              <tr>
                {columns.map((column, index) => (
                  <th
                    key={column}
                    scope="col"
                    className={`whitespace-nowrap px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:px-5 ${
                      index === 0 ? "sticky left-0 bg-background/95" : ""
                    }`}
                  >
                    {column.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {results.map((row, rowIndex) => (
                <tr
                  key={rowIndex}
                  className="transition-colors hover:bg-accent/40"
                >
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column}
                      className={`max-w-[360px] whitespace-nowrap px-4 py-3.5 text-sm text-foreground sm:px-5 ${
                        columnIndex === 0
                          ? "sticky left-0 bg-popover font-medium"
                          : ""
                      } ${typeof row[column] === "number" ? "font-mono text-xs tabular-nums" : ""}`}
                    >
                      {formatValue(column, row[column])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-border bg-background/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-xs text-muted-foreground">
          Fields: <span className="text-foreground/80">{columns.join(" · ")}</span>
        </p>
        <button
          type="button"
          onClick={copyRows}
          className="inline-flex items-center gap-1.5 self-start text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:self-auto"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          ) : (
            <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? "Copied results" : "Copy rows"}
        </button>
      </div>
    </section>
  );
}
