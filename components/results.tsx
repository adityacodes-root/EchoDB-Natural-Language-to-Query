"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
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
  if (value === null || value === undefined) return "Not listed";
  if (column === "valuation" && Number.isFinite(Number(value))) {
    return `$${Number(value).toFixed(1)}B`;
  }
  if (/date|time/i.test(column)) {
    const rawValue = String(value);
    const isoDate = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const date = isoDate
      ? new Date(
          Date.UTC(
            Number(isoDate[1]),
            Number(isoDate[2]) - 1,
            Number(isoDate[3]),
          ),
        )
      : new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return new Intl.DateTimeFormat("en", {
        year: "numeric",
        month: "short",
        day: "numeric",
        ...(isoDate ? { timeZone: "UTC" } : {}),
      }).format(date);
    }
  }
  return String(value);
};

const columnWidth = (column: string) => {
  const name = column.toLowerCase();
  if (name === "id") return "w-16";
  if (name.includes("valuation")) return "w-28";
  if (name.includes("date") || name.includes("time")) return "w-36";
  if (name.includes("country") || name.includes("city")) return "w-40";
  if (name.includes("investor")) return "w-64";
  if (name.includes("industry")) return "w-48";
  return "w-48";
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const firstRowIndex = (currentPage - 1) * pageSize;
  const visibleRows = results.slice(firstRowIndex, firstRowIndex + pageSize);

  useEffect(() => {
    setPage(1);
  }, [results]);

  useEffect(() => {
    tableScrollRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [currentPage, pageSize, viewMode]);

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
      className="results-content-enter mt-8 overflow-hidden border-y border-border bg-popover"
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
              className={`button-feedback inline-flex h-9 items-center gap-2 border-b-2 px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
              className={`button-feedback inline-flex h-9 items-center gap-2 border-b-2 px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 ${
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
            className="button-feedback inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Download results as CSV"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportResults("json")}
            className="button-feedback inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Download results as JSON"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {viewMode === "chart" ? (
        <div className="results-content-enter p-4 sm:p-6">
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
        <>
          {totalPages > 1 && (
            <div className="flex flex-col gap-3 border-b border-border bg-background/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  Rows {firstRowIndex + 1} to{" "}
                  {firstRowIndex + visibleRows.length} of{" "}
                  {results.length.toLocaleString()}
                </p>
                <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  Rows per page
                  <select
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                    className="h-10 border border-input bg-background px-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {[25, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div
                className="flex items-center justify-center gap-2"
                role="group"
                aria-label="Table pagination"
              >
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={currentPage === 1}
                  className="button-feedback inline-flex min-h-11 items-center gap-1 border border-border px-3 text-xs text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </button>
                <span className="min-w-20 text-center font-mono text-xs tabular-nums text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  disabled={currentPage === totalPages}
                  className="button-feedback inline-flex min-h-11 items-center gap-1 border border-border px-3 text-xs text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Next page"
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
          {columns.length > 2 && (
            <p className="px-4 pb-2 text-[11px] text-muted-foreground sm:hidden">
              Swipe the table horizontally to see more columns.
            </p>
          )}
          <div
            ref={tableScrollRef}
            className="max-h-[min(65vh,720px)] max-w-full overflow-auto"
            role="region"
            aria-label="Scrollable query results"
            tabIndex={0}
          >
            <table className="w-full min-w-full table-fixed divide-y divide-border text-sm">
              <caption className="sr-only">
                Results from the generated database query
              </caption>
              <colgroup>
                {columns.map((column) => (
                  <col key={column} className={columnWidth(column)} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-10 bg-background">
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:px-5"
                    >
                      {column.replace(/_/g, " ")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody
                key={`${currentPage}-${pageSize}`}
                className="table-page-enter divide-y divide-border/70"
              >
                {visibleRows.map((row, rowIndex) => (
                  <tr
                    key={firstRowIndex + rowIndex}
                    className="transition-colors hover:bg-accent/40"
                  >
                    {columns.map((column) => {
                      const displayValue = formatValue(column, row[column]);
                      return (
                        <td
                          key={column}
                          className={`px-4 py-3.5 text-sm text-foreground sm:px-5 ${
                            typeof row[column] === "number"
                              ? "font-mono text-xs tabular-nums"
                              : ""
                          }`}
                        >
                          <span className="block truncate" title={displayValue}>
                            {displayValue}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex flex-col gap-3 border-t border-border bg-background/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-xs text-muted-foreground">
          Fields: <span className="text-foreground/80">{columns.join(" · ")}</span>
        </p>
        <button
          type="button"
          onClick={copyRows}
          className="button-feedback inline-flex items-center gap-1.5 self-start text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:self-auto"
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
