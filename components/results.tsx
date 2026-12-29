"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Download,
  Filter,
  Plus,
  Search as SearchIcon,
  Table2,
  X,
} from "lucide-react";
import type { Config, Result } from "@/lib/types";
import { filterAndSortResults } from "@/lib/result-utils";
import type { ColumnFilters, SortDirection } from "@/lib/result-utils";
import { DynamicChart } from "./dynamic-chart";
import { SchemaExplorer } from "./schema-explorer";
import { CustomSelect } from "./ui/custom-select";
import type { DatasetId } from "@/lib/datasets";
import type { ActiveSource } from "@/lib/data-source";
import { toast } from "sonner";

interface ResultsProps {
  results: Result[];
  chartConfig: Config | null;
  chartLoading: boolean;
  chartError: string | null;
  columns: string[];
  datasetId?: DatasetId;
  source?: ActiveSource;
  isPreview?: boolean;
  defaultSortNewest?: boolean;
}

const ISO_DATE_VALUE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}|$)/;

const formatValue = (
  column: string,
  value: string | number | null,
  datasetId?: DatasetId,
) => {
  if (value === null || value === undefined) return "Not listed";
  if (
    datasetId === "unicorns" &&
    column === "valuation" &&
    Number.isFinite(Number(value))
  ) {
    return `$${Number(value).toFixed(1)}B`;
  }
  if (typeof value === "string" && ISO_DATE_VALUE_RE.test(value.trim())) {
    const rawValue = value.trim();
    const isoDate = rawValue.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const date = isoDate
      ? new Date(
          Date.UTC(
            Number(isoDate[1]),
            Number(isoDate[2]) - 1,
            Number(isoDate[3]),
          ),
        )
      : new Date(rawValue);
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

const csvCell = (value: string | number | null | undefined) => {
  const str = String(value ?? "");
  const isFormulaRisk =
    /^[=+\-@\t\r]/.test(str) &&
    !(typeof value === "number" && Number.isFinite(value)) &&
    !/^-\d+(?:\.\d+)?$/.test(str);
  const safe = isFormulaRisk ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function Results({
  results,
  chartConfig,
  chartLoading,
  chartError,
  columns,
  datasetId,
  source,
  isPreview = false,
  defaultSortNewest = false,
}: ResultsProps) {
  const defaultFilterColumn =
    columns.find((col) => col.toLowerCase() !== "id") ?? columns[0] ?? "";
  const idColumn = columns.find((col) => col.toLowerCase() === "id");
  const getInitialSort = (): { column: string; direction: SortDirection } | null =>
    defaultSortNewest && idColumn ? { column: idColumn, direction: "desc" } : null;
  const [viewMode, setViewMode] = useState<"table" | "chart">("table");
  const [copied, setCopied] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [searchTerm, setSearchTerm] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({});
  const [filterColumn, setFilterColumn] = useState(defaultFilterColumn);
  const [filterValue, setFilterValue] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<{
    column: string;
    direction: SortDirection;
  } | null>(getInitialSort);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const filteredResults = useMemo(
    () =>
      filterAndSortResults(results, columns, searchTerm, columnFilters, sort),
    [results, columns, searchTerm, columnFilters, sort],
  );
  const hasActiveFilters =
    Boolean(searchTerm.trim()) || Object.keys(columnFilters).length > 0;
  const totalPages = Math.max(
    1,
    Math.ceil(filteredResults.length / pageSize),
  );
  const currentPage = Math.min(page, totalPages);
  const firstRowIndex = (currentPage - 1) * pageSize;
  const visibleRows = filteredResults.slice(
    firstRowIndex,
    firstRowIndex + pageSize,
  );

  useEffect(() => {
    setPage(1);
    setSearchTerm("");
    setColumnFilters({});
    setFilterColumn(
      columns.find((col) => col.toLowerCase() !== "id") ?? columns[0] ?? "",
    );
    setFilterValue("");
    setFilterOpen(false);
    const nextIdColumn = columns.find((col) => col.toLowerCase() === "id");
    setSort(
      defaultSortNewest && nextIdColumn
        ? { column: nextIdColumn, direction: "desc" }
        : null,
    );
  }, [results, columns, defaultSortNewest]);

  useEffect(() => {
    tableScrollRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [currentPage, pageSize, viewMode, filteredResults.length]);

  const handleAddFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = filterValue.trim();
    if (!filterColumn || !value) return;

    setColumnFilters((current) => ({ ...current, [filterColumn]: value }));
    setFilterValue("");
    setPage(1);
  };

  const handleSort = (column: string) => {
    setSort((current) => ({
      column,
      direction:
        current?.column === column && current.direction === "asc"
          ? "desc"
          : "asc",
    }));
    setPage(1);
  };

  const clearFilters = () => {
    setSearchTerm("");
    setColumnFilters({});
    setFilterValue("");
    setPage(1);
  };

  const exportResults = (format: "csv" | "json") => {
    const content =
      format === "csv"
        ? [
            columns.map(csvCell).join(","),
            ...filteredResults.map((row) =>
              columns.map((column) => csvCell(row[column])).join(","),
            ),
          ].join("\r\n")
        : JSON.stringify(filteredResults, null, 2);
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
      await navigator.clipboard.writeText(
        JSON.stringify(filteredResults, null, 2),
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy the query results.");
    }
  };

  return (
    <section
      className="results-content-enter mt-8 border-y border-border bg-popover"
      aria-label="Query results"
    >
      <div className="flex flex-col gap-4 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <p className="font-serif text-xl tracking-tight">Result set</p>
          <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
            {filteredResults.length.toLocaleString()}{" "}
            {filteredResults.length === 1 ? "row" : "rows"}
            {hasActiveFilters &&
              ` matching · ${results.length.toLocaleString()} total`}{" "}
            · {columns.length}{" "}
            {columns.length === 1 ? "field" : "fields"}
            {isPreview && " · preview only (search & filters cover these rows)"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SchemaExplorer datasetId={datasetId} source={source} className="shrink-0" />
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
            aria-label="Download current results as CSV"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportResults("json")}
            className="button-feedback inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Download current results as JSON"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      <div className="space-y-3 border-b border-border bg-background/50 px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search all result fields</span>
            <SearchIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setPage(1);
              }}
              placeholder={
                results.length > pageSize
                  ? `Search all ${results.length.toLocaleString()} returned rows`
                  : "Search all result fields"
              }
              className="h-10 w-full border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((open) => !open)}
              className="button-feedback inline-flex h-10 items-center gap-2 border border-border px-3 text-xs font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filter
              {Object.keys(columnFilters).length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center bg-primary px-1 text-[10px] text-primary-foreground">
                  {Object.keys(columnFilters).length}
                </span>
              )}
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="button-feedback inline-flex h-10 items-center gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>

        {filterOpen && (
          <form
            onSubmit={handleAddFilter}
            className="flex flex-col gap-2 border border-border bg-popover p-3 sm:flex-row sm:items-end"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <span>Field</span>
              <CustomSelect
                ariaLabel="Filter field"
                value={filterColumn}
                onValueChange={setFilterColumn}
                options={columns.map((column) => ({
                  value: column,
                  label: column.replace(/_/g, " "),
                }))}
                triggerClassName="h-10 bg-background px-2.5 text-sm"
                menuClassName="min-w-[14rem]"
              />
            </div>
            <label className="flex min-w-0 flex-[2] flex-col gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Contains
              <input
                value={filterValue}
                onChange={(event) => setFilterValue(event.target.value)}
                placeholder="Enter a value"
                className="h-10 border border-input bg-background px-3 text-sm font-normal normal-case tracking-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <button
              type="submit"
              disabled={!filterColumn || !filterValue.trim()}
              className="button-feedback inline-flex h-10 items-center justify-center gap-1.5 bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add filter
            </button>
          </form>
        )}
        {filterOpen && filterValue.trim() && (
          <p className="text-[11px] text-muted-foreground">
            Press Enter or click Add filter to apply this filter.
          </p>
        )}

        {Object.keys(columnFilters).length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Active filters">
            {Object.entries(columnFilters).map(([column, value]) => (
              <span
                key={column}
                className="inline-flex min-h-8 items-center gap-2 border border-border bg-popover px-2.5 text-xs text-foreground"
              >
                <span className="text-muted-foreground">
                  {column.replace(/_/g, " ")} contains
                </span>
                <span className="max-w-40 truncate font-medium" title={value}>
                  {value}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setColumnFilters((current) => {
                      const next = { ...current };
                      delete next[column];
                      return next;
                    });
                    setPage(1);
                  }}
                  className="text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Remove ${column} filter`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {filteredResults.length === 0 ? (
        <div className="px-4 py-16 text-center sm:px-5">
          <p className="font-serif text-lg">No matching rows</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Adjust your search or filters to see more results.
          </p>
        </div>
      ) : viewMode === "chart" ? (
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
            <DynamicChart
              chartData={filteredResults}
              chartConfig={chartConfig}
            />
          ) : null}
        </div>
      ) : (
        <>
          {totalPages > 1 && (
            <div className="flex flex-col gap-3 border-b border-border bg-background/50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  Rows {firstRowIndex + 1} to{" "}
                  {firstRowIndex + visibleRows.length} of{" "}
                  {filteredResults.length.toLocaleString()}
                  {hasActiveFilters && " matching"}
                </p>
                <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <span>Rows per page</span>
                  <CustomSelect
                    ariaLabel="Rows per page"
                    value={String(pageSize)}
                    onValueChange={(nextValue) => {
                      setPageSize(Number(nextValue));
                      setPage(1);
                    }}
                    options={[25, 50, 100].map((size) => ({
                      value: String(size),
                      label: String(size),
                    }))}
                    align="right"
                    className="w-[74px]"
                    triggerClassName="h-9 bg-background px-2.5 font-mono text-xs tabular-nums"
                    menuClassName="min-w-[74px]"
                  />
                </div>
              </div>
              <div
                className="flex flex-wrap items-center justify-center gap-2"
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
                      aria-sort={
                        sort?.column === column
                          ? sort.direction === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className="whitespace-nowrap px-4 py-0 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:px-5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(column)}
                        className="button-feedback inline-flex min-h-11 w-full items-center justify-between gap-2 text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Sort by ${column.replace(/_/g, " ")}`}
                      >
                        <span>{column.replace(/_/g, " ")}</span>
                        {sort?.column === column ? (
                          sort.direction === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
                        )}
                      </button>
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
                      const displayValue = formatValue(
                        column,
                        row[column],
                        source?.kind === "builtin" ? source.id : datasetId,
                      );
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

      <div className="flex flex-col gap-3 border-t border-border bg-background/50 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="min-w-0 break-words text-xs text-muted-foreground">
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
          {copied
            ? "Copied results"
            : hasActiveFilters
              ? "Copy matching rows"
              : "Copy rows"}
        </button>
      </div>
    </section>
  );
}
