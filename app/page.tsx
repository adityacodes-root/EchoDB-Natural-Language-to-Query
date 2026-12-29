/*
Product: EchoDB, a natural-language PostgreSQL query tool for multiple datasets.
Character: exact, archival, direct.
World: a printed data ledger with warm paper, black ink and a terracotta ruling accent.
Moment: a submitted question opens a focused results workspace with a persistent way back to the query.
Signature: tabular figures and quiet terracotta rules tie record counts to SQL fields.
Concept: Querying opens a focused results workspace for the selected dataset.
*/

"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteCsvDataset,
  disconnectExternalPostgres,
  generateChartConfig,
  generateQuery,
  getDatasetWorkspaceStatus,
  listCustomSources,
  refreshExternalSchema,
  resetDatasetWorkspace,
  runGenerateSQLQuery,
} from "./actions";
import {
  MAX_CHART_SAMPLE_ROWS,
  getSqlWriteOperation,
  isMissingWhereClause,
} from "@/lib/security";
import { Button } from "@/components/ui/button";
import { Config, Result } from "@/lib/types";
import { Results } from "@/components/results";
import { SuggestedQueries } from "@/components/suggested-queries";
import { QueryViewer } from "@/components/query-viewer";
import { Search } from "@/components/search";
import { Header } from "@/components/header";
import { ChatbotDialog } from "@/components/chatbot-dialog";
import { SchemaExplorer } from "@/components/schema-explorer";
import { AmbientBackground } from "@/components/ambient-background";
import { ConnectSourceDialog } from "@/components/connect-source-dialog";
import { CustomSelect, type SelectGroup } from "@/components/ui/custom-select";
import {
  getSourceFields,
  toSourceRef,
  type ActiveSource,
  type CsvDatasetSummary,
  type ExternalTableInfo,
} from "@/lib/data-source";
import {
  DATASETS,
  DATASET_OPTIONS,
  isDatasetId,
} from "@/lib/datasets";

const CUSTOM_STARTER_QUERIES = [
  { category: "Overview", query: "How many rows are in each table?" },
  { category: "Preview", query: "Preview the first 25 rows." },
  { category: "Summary", query: "Show summary counts and averages for the main numeric columns." },
  { category: "Quality", query: "Which columns have the most missing or null values?" },
];

function buildStarterQueries(source: ActiveSource) {
  if (source.kind !== "postgres") return CUSTOM_STARTER_QUERIES;

  const active = source.tables.filter((t) =>
    source.selectedTables.includes(t.tableName),
  );
  const items: Array<{ category: string; query: string }> = [];

  if (active.length === 1) {
    const t = active[0];
    items.push({ category: "Overview", query: `How many rows are in ${t.tableName}?` });
    items.push({ category: "Preview", query: `Preview the first 25 rows of ${t.tableName}.` });
  } else if (active.length > 1) {
    const fk = active.flatMap((t) => t.foreignKeys)[0];
    if (fk) {
      const [left, right] = fk.split("->").map((s) => s.trim().split(".")[0]);
      items.push({
        category: "Join",
        query: `Join ${left} and ${right} to show counts and totals grouped by ${right}.`,
      });
    }
    items.push({
      category: "Overview",
      query: `Compare total row counts across ${active.map((t) => t.tableName).join(", ")}.`,
    });
    items.push({
      category: "Preview",
      query: `Preview the first 20 rows of ${active[0].tableName}.`,
    });
  }

  const numericTable = active.find((t) =>
    t.fields.some((f) => /INT|NUMERIC|DECIMAL|DOUBLE|REAL|FLOAT/i.test(f.sqlType) && f.name !== "id"),
  );
  if (numericTable) {
    const numCol = numericTable.fields.find(
      (f) => /INT|NUMERIC|DECIMAL|DOUBLE|REAL|FLOAT/i.test(f.sqlType) && f.name !== "id" && !f.name.endsWith("_id"),
    );
    if (numCol) {
      items.push({
        category: "Summary",
        query: `Show the top 10 rows in ${numericTable.tableName} ordered by ${numCol.name}.`,
      });
    }
  }

  if (items.length < 4) {
    items.push({
      category: "Quality",
      query: `Which columns in ${active[0]?.tableName ?? "the database"} have missing or null values?`,
    });
  }

  return items.slice(0, 4);
}

type OperationResult = {
  message: string;
  affectedRows: number | null;
  operation: string;
};

type PendingWrite = {
  sql: string;
  operation: string;
  missingWhere: boolean;
  question: string;
};

export default function Page() {
  const [activeSource, setActiveSource] = useState<ActiveSource>({
    kind: "builtin",
    id: "unicorns",
  });
  const [csvDatasets, setCsvDatasets] = useState<CsvDatasetSummary[]>([]);
  const [externalConnection, setExternalConnection] = useState<{
    label: string;
    allowWrites: boolean;
    tables: ExternalTableInfo[];
  } | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [submittedQuestion, setSubmittedQuestion] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [activeQuery, setActiveQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(1);
  const [chartConfig, setChartConfig] = useState<Config | null>(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [operationResult, setOperationResult] =
    useState<OperationResult | null>(null);
  const [pendingWrite, setPendingWrite] = useState<PendingWrite | null>(null);
  const [workspaceModified, setWorkspaceModified] = useState(false);
  const [resettingWorkspace, setResettingWorkspace] = useState(false);
  const [refreshingSchema, setRefreshingSchema] = useState(false);
  const requestId = useRef(0);

  const builtinDataset =
    activeSource.kind === "builtin" ? DATASETS[activeSource.id] : null;
  const sourceLabel =
    activeSource.kind === "builtin"
      ? DATASETS[activeSource.id].label
      : activeSource.label;
  const sourceDescription =
    activeSource.kind === "builtin"
      ? DATASETS[activeSource.id].description
      : activeSource.kind === "csv"
        ? "Uploaded CSV in your private sandbox with full SQL querying and CRUD support."
        : `Connected external PostgreSQL database (${activeSource.allowWrites ? "read/write enabled" : "read-only"}).`;
  const sourceTableLabel =
    activeSource.kind === "builtin"
      ? DATASETS[activeSource.id].tableName
      : activeSource.kind === "csv"
        ? activeSource.tableName
        : activeSource.selectedTables.join(", ");
  const sourceFieldCount = builtinDataset
    ? builtinDataset.fields.length
    : getSourceFields(activeSource).length;
  const sourceRef = toSourceRef(activeSource);
  const selectValue =
    activeSource.kind === "builtin"
      ? `builtin:${activeSource.id}`
      : activeSource.kind === "csv"
        ? `csv:${activeSource.tableName}`
        : "postgres:active";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [submitted]);

  useEffect(() => {
    let active = true;
    listCustomSources()
      .then((data) => {
        if (!active) return;
        setCsvDatasets(data.csvDatasets);
        setExternalConnection(data.externalConnection);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeSource.kind !== "builtin") {
      setWorkspaceModified(false);
      return;
    }
    let active = true;
    getDatasetWorkspaceStatus(activeSource.id)
      .then(({ modified }) => {
        if (active) setWorkspaceModified(modified);
      })
      .catch(() => {
        if (active) setWorkspaceModified(false);
      });
    return () => {
      active = false;
    };
  }, [activeSource]);

  const clearExistingData = () => {
    setActiveQuery("");
    setResults([]);
    setColumns([]);
    setChartConfig(null);
    setChartError(null);
    setError(null);
    setOperationResult(null);
    setPendingWrite(null);
    setChartLoading(false);
  };

  const handleResetWorkspace = async () => {
    if (resettingWorkspace || activeSource.kind !== "builtin") return;
    setResettingWorkspace(true);
    try {
      const outcome = await resetDatasetWorkspace(activeSource.id);
      if (!outcome.ok) {
        toast.error(outcome.error);
        return;
      }
      setWorkspaceModified(false);
      if (outcome.reset) {
        toast.success(`Reset "${sourceLabel}" to the original data.`);
      }
      if (submitted) {
        returnToQuery();
      }
    } catch (resetError) {
      toast.error(
        resetError instanceof Error
          ? resetError.message
          : "Could not reset this dataset.",
      );
    } finally {
      setResettingWorkspace(false);
    }
  };

  const handleDeleteCsv = async () => {
    if (activeSource.kind !== "csv" || resettingWorkspace) return;
    setResettingWorkspace(true);
    try {
      const outcome = await deleteCsvDataset(activeSource.tableName);
      if (!outcome.ok) {
        toast.error(outcome.error);
        return;
      }
      setCsvDatasets((current) =>
        current.filter((item) => item.tableName !== activeSource.tableName),
      );
      setActiveSource({ kind: "builtin", id: "unicorns" });
      toast.success(`Removed "${activeSource.label}".`);
      if (submitted) returnToQuery();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove CSV.");
    } finally {
      setResettingWorkspace(false);
    }
  };

  const handleDisconnectPostgres = async () => {
    if (resettingWorkspace) return;
    setResettingWorkspace(true);
    try {
      await disconnectExternalPostgres();
      setExternalConnection(null);
      setActiveSource({ kind: "builtin", id: "unicorns" });
      toast.success("Disconnected external database.");
      if (submitted) returnToQuery();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not disconnect database.",
      );
    } finally {
      setResettingWorkspace(false);
    }
  };

  const handleRefreshSchema = async () => {
    if (refreshingSchema || activeSource.kind !== "postgres") return;
    setRefreshingSchema(true);
    try {
      const outcome = await refreshExternalSchema();
      if (!outcome.ok) {
        toast.error(outcome.error);
        return;
      }
      const tables = outcome.tables;
      const availableNames = new Set(tables.map((t) => t.tableName));
      setExternalConnection((current) =>
        current ? { ...current, tables } : current,
      );
      setActiveSource((current) => {
        if (current.kind !== "postgres") return current;
        const kept = current.selectedTables.filter((name) =>
          availableNames.has(name),
        );
        return {
          ...current,
          tables,
          selectedTables:
            kept.length > 0 ? kept : tables.slice(0, 10).map((t) => t.tableName),
        };
      });
      toast.success(`Schema refreshed (${tables.length} ${tables.length === 1 ? "table" : "tables"}).`);
    } catch {
      toast.error("Could not refresh the database schema.");
    } finally {
      setRefreshingSchema(false);
    }
  };

  const handleToggleExternalTable = (tableName: string) => {
    requestId.current += 1;
    setLoading(false);
    setActiveSource((current) => {
      if (current.kind !== "postgres") return current;
      const isSelected = current.selectedTables.includes(tableName);
      if (isSelected && current.selectedTables.length === 1) {
        toast.error("Keep at least one table selected.");
        return current;
      }
      const next = isSelected
        ? current.selectedTables.filter((name) => name !== tableName)
        : [...current.selectedTables, tableName];
      return { ...current, selectedTables: next };
    });
  };

  const handleSelectChange = (value: string) => {
    // Invalidate any in-flight request from the previous dataset
    requestId.current += 1;
    setLoading(false);
    setChartLoading(false);
    if (value.startsWith("builtin:")) {
      const id = value.slice("builtin:".length);
      if (isDatasetId(id)) {
        setActiveSource({ kind: "builtin", id });
      }
    } else if (value.startsWith("csv:")) {
      const tableName = value.slice("csv:".length);
      const csv = csvDatasets.find((item) => item.tableName === tableName);
      if (csv) {
        setActiveSource({
          kind: "csv",
          tableName: csv.tableName,
          label: csv.label,
          fields: csv.fields,
        });
      }
    } else if (value === "postgres:active" && externalConnection) {
      setActiveSource({
        kind: "postgres",
        label: externalConnection.label,
        selectedTables: externalConnection.tables.slice(0, 10).map((t) => t.tableName),
        tables: externalConnection.tables,
        allowWrites: externalConnection.allowWrites,
      });
    }
  };

  const handleClear = () => {
    requestId.current += 1;
    setSubmitted(false);
    setInputValue("");
    setSubmittedQuestion("");
    setLoading(false);
    clearExistingData();
  };

  const returnToQuery = () => {
    requestId.current += 1;
    setSubmitted(false);
    setInputValue(submittedQuestion);
    setLoading(false);
    clearExistingData();
  };

  const executeSql = async (
    query: string,
    question: string,
    currentRequestId: number,
    isWrite: boolean,
    allowAutoFix = false,
  ) => {
    setPendingWrite(null);
    setActiveQuery(query);
    setLoading(true);
    setLoadingStep(2);

    try {
      const outcome = await runGenerateSQLQuery(query, sourceRef, {
        question,
        autoFix: allowAutoFix && !isWrite,
      });
      if (currentRequestId !== requestId.current) return;
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }

      const result = outcome.result;
      if (outcome.autoFixed) {
        setActiveQuery(outcome.sql);
        toast.info("Adjusted the SQL automatically after a database error.");
      }

      if (isWrite && activeSource.kind === "builtin") {
        setWorkspaceModified(true);
      }

      if (!Array.isArray(result)) {
        setOperationResult(result);
        setLoading(false);
        return;
      }

      setResults(result);
      setColumns(result.length > 0 ? Object.keys(result[0]) : []);
      setLoading(false);

      if (result.length >= 2) {
        setChartLoading(true);
        try {
          const generation = await generateChartConfig(
            result.slice(0, MAX_CHART_SAMPLE_ROWS),
            question,
            sourceRef,
            result.length,
          );
          if (currentRequestId === requestId.current) {
            if (generation.ok) {
              setChartConfig(generation.config);
            } else {
              setChartError(generation.error);
            }
          }
        } catch (chartGenerationError) {
          if (currentRequestId === requestId.current) {
            setChartError(
              chartGenerationError instanceof Error
                ? chartGenerationError.message
                : "Chart generation failed.",
            );
          }
        } finally {
          if (currentRequestId === requestId.current) {
            setChartLoading(false);
          }
        }
      }
    } catch (queryError) {
      if (currentRequestId === requestId.current) {
        setError(
          queryError instanceof Error
            ? queryError.message
            : "The query could not be completed.",
        );
      }
    } finally {
      if (currentRequestId === requestId.current) {
        setLoading(false);
      }
    }
  };

  const handleConfirmWrite = async () => {
    if (!pendingWrite || loading) return;
    const currentRequestId = ++requestId.current;
    await executeSql(
      pendingWrite.sql,
      pendingWrite.question,
      currentRequestId,
      true,
    );
  };

  const handleRunEditedSql = (sql: string, overrideQuestion?: string) => {
    const trimmed = sql.trim();
    if (!trimmed || loading) return;

    const currentRequestId = ++requestId.current;
    const question = overrideQuestion?.trim() || submittedQuestion || "Custom SQL query";
    clearExistingData();
    setActiveQuery(trimmed);
    setSubmitted(true);
    setSubmittedQuestion(question);

    const writeOp = getSqlWriteOperation(trimmed);
    if (writeOp) {
      setPendingWrite({
        sql: trimmed,
        operation: writeOp,
        missingWhere: isMissingWhereClause(trimmed),
        question,
      });
      return;
    }

    void executeSql(trimmed, question, currentRequestId, false);
  };

  const handlePreviewTable = (targetTable?: string, latestFirst = false) => {
    if (loading) return;
    const tableName =
      targetTable ??
      (activeSource.kind === "builtin"
        ? DATASETS[activeSource.id].tableName
        : activeSource.kind === "csv"
          ? activeSource.tableName
          : activeSource.selectedTables[0]);
    if (!tableName) return;

    const quoted = /^[a-z_][a-z0-9_]*$/.test(tableName)
      ? tableName
      : `"${tableName.replace(/"/g, '""')}"`;

    let orderClause = "";
    if (latestFirst || (activeSource.kind === "builtin" && workspaceModified)) {
      const fields = getSourceFields(activeSource);
      const hasId = fields.some((f) => f.name.toLowerCase() === "id");
      orderClause = hasId ? " ORDER BY id DESC" : " ORDER BY ctid DESC";
    }

    const sql = `SELECT * FROM ${quoted}${orderClause} LIMIT 25`;
    const currentRequestId = ++requestId.current;
    const label =
      latestFirst || (activeSource.kind === "builtin" && workspaceModified)
        ? `Latest 25 rows in ${tableName}`
        : `Preview ${tableName} (first 25 rows)`;

    clearExistingData();
    setSubmitted(true);
    setSubmittedQuestion(label);
    void executeSql(sql, label, currentRequestId, false);
  };

  const handleSubmit = async (suggestion?: string) => {
    const question = (suggestion ?? inputValue).trim();
    if (!question || loading) return;

    const currentRequestId = ++requestId.current;
    setSubmittedQuestion(question);
    setInputValue("");
    setSubmitted(true);
    clearExistingData();
    setLoading(true);
    setLoadingStep(1);

    try {
      const generated = await generateQuery(question, sourceRef);
      if (currentRequestId !== requestId.current) return;
      if (!generated.ok) {
        setError(generated.error);
        setLoading(false);
        return;
      }
      const query = generated.sql;
      if (!query.trim()) {
        setError("No SQL query was generated. Try rephrasing your question.");
        setLoading(false);
        return;
      }

      const writeOp = getSqlWriteOperation(query);
      if (writeOp) {
        setActiveQuery(query);
        setPendingWrite({
          sql: query,
          operation: writeOp,
          missingWhere: isMissingWhereClause(query),
          question,
        });
        setLoading(false);
        return;
      }

      await executeSql(query, question, currentRequestId, false, true);
    } catch (queryError) {
      if (currentRequestId === requestId.current) {
        setError(
          queryError instanceof Error
            ? queryError.message
            : "The query could not be completed.",
        );
        setLoading(false);
      }
    }
  };

  return (
    <main className="relative min-h-screen">
      <AmbientBackground dimmed={submitted} />
      <div className="relative z-10 mx-auto w-full max-w-6xl px-3 pb-16 sm:px-6 lg:px-8 2xl:max-w-7xl">
        <Header handleClear={handleClear} />

        {!submitted ? (
          <>
            <section className="grid gap-8 border-b border-border pb-8 pt-7 sm:pb-9 sm:pt-9 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center lg:gap-12">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Interactive SQL workspace
                </p>
                <h1 className="mt-4 max-w-2xl text-balance font-serif text-[clamp(2rem,4.6vw,3.5rem)] font-normal leading-[1.06] tracking-[-0.04em]">
                  Ask your database in plain English.
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:mt-5 sm:text-base sm:leading-7">
                  Run questions or safe sandbox edits, inspect and edit the
                  generated SQL, and view results as tables or charts. Use a
                  built-in dataset, upload a CSV, or connect PostgreSQL.
                </p>
                <div className="mt-6 max-w-xl border-t border-border/70 pt-3.5 text-xs leading-5 text-muted-foreground">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {activeSource.kind === "builtin"
                      ? "Active dataset"
                      : activeSource.kind === "csv"
                        ? "Uploaded CSV"
                        : "Connected database"}
                  </span>
                  <span aria-hidden="true" className="mx-2 text-border">
                    ·
                  </span>
                  <span className="font-medium text-foreground">
                    {sourceLabel}
                  </span>
                  <p className="mt-1">{sourceDescription}</p>
                </div>
              </div>
              <div>
                <div className="mb-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Choose a dataset
                    </span>
                    <ConnectSourceDialog
                      onCsvUploaded={(csv) => {
                        setCsvDatasets((current) => [...current, csv]);
                        setActiveSource({
                          kind: "csv",
                          tableName: csv.tableName,
                          label: csv.label,
                          fields: csv.fields,
                        });
                      }}
                      onPostgresConnected={({
                        label,
                        allowWrites,
                        tables,
                        selectedTables,
                      }) => {
                        setExternalConnection({ label, allowWrites, tables });
                        setActiveSource({
                          kind: "postgres",
                          label,
                          allowWrites,
                          tables,
                          selectedTables,
                        });
                      }}
                    />
                  </div>
                  <CustomSelect
                    ariaLabel="Choose a dataset"
                    value={selectValue}
                    onValueChange={handleSelectChange}
                    disabled={loading}
                    groups={
                      [
                        {
                          label: "Built-in datasets",
                          options: DATASET_OPTIONS.map((option) => ({
                            value: `builtin:${option.id}`,
                            label: option.label,
                          })),
                        },
                        ...(csvDatasets.length > 0
                          ? [
                              {
                                label: "Uploaded CSVs",
                                options: csvDatasets.map((csv) => ({
                                  value: `csv:${csv.tableName}`,
                                  label: csv.label,
                                  meta: `${csv.rowCount.toLocaleString()} rows`,
                                })),
                              },
                            ]
                          : []),
                        ...(externalConnection
                          ? [
                              {
                                label: "Connected database",
                                options: [
                                  {
                                    value: "postgres:active",
                                    label: externalConnection.label,
                                    meta: `${externalConnection.tables.length} tables`,
                                  },
                                ],
                              },
                            ]
                          : []),
                      ] satisfies SelectGroup[]
                    }
                    className="w-full"
                  />
                </div>
                <div
                  className="grid grid-cols-2 border-y border-border lg:grid-cols-1"
                  aria-label="Dataset index"
                >
                  <div className="border-r border-border px-4 py-3 lg:border-b lg:border-r-0 lg:px-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                        {activeSource.kind === "postgres"
                          ? `Active tables (${activeSource.selectedTables.length} of ${activeSource.tables.length})`
                          : "PostgreSQL table"}
                      </p>
                      {activeSource.kind === "postgres" && (
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={handleRefreshSchema}
                            disabled={refreshingSchema}
                            title="Refresh schema from database"
                            aria-label="Refresh schema"
                            className="text-muted-foreground hover:text-primary disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${refreshingSchema ? "animate-spin" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                          {activeSource.tables.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSource((current) => {
                                  if (current.kind !== "postgres") return current;
                                  const allSelected =
                                    current.selectedTables.length ===
                                    current.tables.length;
                                  return {
                                    ...current,
                                    selectedTables: allSelected
                                      ? [current.tables[0].tableName]
                                      : current.tables.map((t) => t.tableName),
                                  };
                                })
                              }
                              className="text-[10px] font-medium text-primary hover:underline"
                            >
                              {activeSource.selectedTables.length ===
                              activeSource.tables.length
                                ? "Only first"
                                : "Select all"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {activeSource.kind === "postgres" ? (
                      <div
                        className="mt-2 flex flex-wrap gap-1.5"
                        role="group"
                        aria-label="Toggle active tables"
                      >
                        {activeSource.tables.map((table) => {
                          const selected = activeSource.selectedTables.includes(
                            table.tableName,
                          );
                          return (
                            <span
                              key={table.tableName}
                              className={`inline-flex items-center border font-mono text-[11px] transition-colors ${
                                selected
                                  ? "border-primary bg-primary/10 text-foreground"
                                  : "border-border text-muted-foreground"
                              }`}
                            >
                              <button
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                  handleToggleExternalTable(table.tableName)
                                }
                                className="px-2 py-0.5 hover:text-foreground"
                              >
                                {table.tableName}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePreviewTable(table.tableName)
                                }
                                title={`Preview ${table.tableName}`}
                                aria-label={`Preview ${table.tableName}`}
                                className="border-l border-border/70 px-1.5 py-0.5 text-muted-foreground hover:text-primary"
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <p
                        className="mt-1 truncate font-mono text-sm font-medium"
                        title={sourceTableLabel}
                      >
                        {sourceTableLabel}
                      </p>
                    )}
                  </div>
                  <div className="px-4 py-3 lg:px-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Fields
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {sourceFieldCount} available
                    </p>
                  </div>
                </div>
                <SchemaExplorer source={activeSource} className="mt-3 w-full" />
                <button
                  type="button"
                  onClick={() => handlePreviewTable()}
                  disabled={loading}
                  className="button-feedback mt-2 inline-flex h-9 w-full items-center justify-between gap-2 border border-border bg-transparent px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Preview rows
                  </span>
                  <span className="font-mono text-muted-foreground">
                    first 25
                  </span>
                </button>
                {activeSource.kind === "builtin" && workspaceModified && (
                  <div className="mt-2 flex items-center justify-between gap-2 border border-border bg-popover px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      Sandbox modified
                    </span>
                    <button
                      type="button"
                      onClick={handleResetWorkspace}
                      disabled={resettingWorkspace}
                      className="button-feedback inline-flex items-center gap-1.5 font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      {resettingWorkspace ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      )}
                      Reset dataset
                    </button>
                  </div>
                )}
                {activeSource.kind === "csv" && (
                  <div className="mt-2 flex items-center justify-between gap-2 border border-border bg-popover px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Uploaded CSV</span>
                    <button
                      type="button"
                      onClick={handleDeleteCsv}
                      disabled={resettingWorkspace}
                      className="button-feedback inline-flex items-center gap-1.5 font-medium text-destructive hover:underline disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                )}
                {activeSource.kind === "postgres" && (
                  <div className="mt-2 flex items-center justify-between gap-2 border border-border bg-popover px-3 py-2 text-xs">
                    <span className="text-muted-foreground">
                      {activeSource.allowWrites ? "Read / Write" : "Read-only"}
                    </span>
                    <button
                      type="button"
                      onClick={handleDisconnectPostgres}
                      disabled={resettingWorkspace}
                      className="button-feedback inline-flex items-center gap-1.5 font-medium text-destructive hover:underline disabled:opacity-50"
                    >
                      <Unplug className="h-3 w-3" aria-hidden="true" />
                      Disconnect
                    </button>
                  </div>
                )}
              </div>
            </section>

            <Search
              handleSubmit={handleSubmit}
              inputValue={inputValue}
              setInputValue={setInputValue}
              loading={loading}
              datasetLabel={sourceLabel}
              placeholder={
                builtinDataset?.suggestions[0]?.query ??
                "Ask a question about your data"
              }
            />
            {builtinDataset ? (
              <SuggestedQueries
                handleSuggestionClick={handleSubmit}
                datasetId={builtinDataset.id}
              />
            ) : (
              <section className="mt-12" aria-labelledby="custom-suggestions-heading">
                <div className="border-b border-border pb-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-primary">
                    Try a query
                  </p>
                  <h2
                    id="custom-suggestions-heading"
                    className="mt-1 font-serif text-2xl tracking-tight"
                  >
                    Explore your data
                  </h2>
                </div>
                <div className="grid gap-x-10 sm:grid-cols-2">
                  {buildStarterQueries(activeSource).map(({ category, query }, index) => (
                    <button
                      key={query}
                      type="button"
                      onClick={() => void handleSubmit(query)}
                      className="button-feedback group flex min-h-[76px] items-start gap-3 border-b border-border/80 py-4 text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="pt-0.5 font-mono text-[10px] text-muted-foreground">
                        0{index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                          {category}
                        </span>
                        <span className="text-sm leading-5">{query}</span>
                      </span>
                      <ArrowUpRight
                        className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <section
            className="query-workspace-enter min-h-[calc(100dvh-5rem)]"
            aria-live="polite"
          >
            <div className="sticky top-0 z-30 -mx-3 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-3 py-3 sm:-mx-6 sm:gap-3 sm:px-6 lg:-mx-8 lg:px-8">
              <button
                type="button"
                onClick={returnToQuery}
                className="button-feedback inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-11 sm:gap-2"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Back to query</span>
                <span className="sm:hidden">Back</span>
              </button>
              <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
                {sourceLabel}
              </span>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {activeSource.kind === "builtin" && workspaceModified && (
                  <button
                    type="button"
                    onClick={handleResetWorkspace}
                    disabled={resettingWorkspace}
                    className="button-feedback inline-flex h-10 shrink-0 items-center gap-1.5 border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                    title="Discard sandbox changes and restore the original table"
                  >
                    {resettingWorkspace ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">Reset dataset</span>
                    <span className="sm:hidden">Reset</span>
                  </button>
                )}
                <ChatbotDialog
                  source={activeSource}
                  onWorkspaceModified={() => {
                    if (activeSource.kind === "builtin") {
                      setWorkspaceModified(true);
                    }
                  }}
                  onOpenSql={(sql, question) => {
                    handleRunEditedSql(sql, question);
                  }}
                />
              </div>
            </div>

            <div className="pt-6 sm:pt-8">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleSubmit();
                }}
                className="mb-4 flex items-center gap-2 border border-border bg-popover p-1.5 focus-within:border-primary/60"
                aria-label="Run another query"
              >
                <input
                  type="text"
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                  maxLength={500}
                  disabled={loading}
                  placeholder={
                    activeSource.kind === "postgres" &&
                    activeSource.selectedTables.length > 1
                      ? `Ask about ${activeSource.selectedTables.join(", ")} (e.g. "show all")…`
                      : `Ask another question or run a CRUD command on ${sourceLabel.toLowerCase()}…`
                  }
                  aria-label={`Ask another question about ${sourceLabel}`}
                  className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/75 disabled:opacity-50"
                />
                <Button
                  type="submit"
                  disabled={!inputValue.trim() || loading}
                  className="h-10 shrink-0 gap-2 rounded-none px-4 text-xs"
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{loading ? "Working" : "Run"}</span>
                </Button>
              </form>

              <div className="mb-6 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Your question
                  </p>
                  <h1 className="mt-2 max-w-4xl text-balance text-xl font-medium leading-7 tracking-tight sm:text-2xl">
                    {submittedQuestion}
                  </h1>
                </div>
                {activeQuery && (
                  <QueryViewer
                    activeQuery={activeQuery}
                    inputValue={submittedQuestion}
                    datasetId={sourceRef}
                    onRunQuery={handleRunEditedSql}
                    loading={loading}
                  />
                )}
              </div>

              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-serif text-2xl tracking-tight">Results</h2>
                {results.length > 0 && !loading && (
                  <p className="font-mono text-xs tabular-nums text-muted-foreground">
                    {results.length.toLocaleString()}{" "}
                    {results.length === 1 ? "row" : "rows"} returned
                  </p>
                )}
              </div>

              {loading && (
                <div className="flex items-center gap-3 border-y border-border bg-popover px-4 py-5 text-sm">
                  <Loader2
                    className="h-4 w-4 animate-spin text-primary"
                    aria-hidden="true"
                  />
                  <span>
                    {loadingStep === 1
                      ? "Translating your question into SQL…"
                      : "Running the query…"}
                  </span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-3 border-l-2 border-destructive bg-destructive/5 px-4 py-4 text-sm"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-medium">The query could not be completed</p>
                    <p className="mt-1.5 whitespace-pre-wrap break-words leading-6 text-muted-foreground">
                      {error}
                    </p>
                  </div>
                </div>
              )}

              {!loading && pendingWrite && (
                <div className="space-y-4 border-l-2 border-primary bg-popover px-5 py-5 text-sm">
                  <div className="flex items-start gap-3">
                    <ShieldAlert
                      className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        Confirm {pendingWrite.operation} query
                      </p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {pendingWrite.missingWhere
                          ? "Warning: this statement has no WHERE clause and will affect every row. "
                          : ""}
                        {activeSource.kind === "postgres"
                          ? "This will execute directly on your connected external PostgreSQL database."
                          : "Changes run in your isolated workspace sandbox—original data stays untouched and you can reset anytime."}
                      </p>
                    </div>
                  </div>
                  <pre className="max-h-60 overflow-auto border border-border bg-background px-4 py-3 font-mono text-xs leading-6 text-foreground">
                    <code>{pendingWrite.sql}</code>
                  </pre>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      onClick={handleConfirmWrite}
                      className="h-9 rounded-none px-4 text-xs"
                    >
                      Run {pendingWrite.operation}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={returnToQuery}
                      className="h-9 rounded-none px-4 text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {!loading && operationResult && (
                <div className="flex flex-wrap items-start justify-between gap-4 border-l-2 border-primary bg-primary/5 px-4 py-4 text-sm">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-medium">
                        {operationResult.operation} completed
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {operationResult.message}
                        {operationResult.affectedRows !== null &&
                          ` · ${operationResult.affectedRows} ${
                            operationResult.affectedRows === 1 ? "row" : "rows"
                          } affected`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handlePreviewTable(
                          undefined,
                          operationResult.operation === "INSERT",
                        )
                      }
                      disabled={loading}
                      className="button-feedback inline-flex h-8 items-center gap-1.5 border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      {operationResult.operation === "INSERT"
                        ? "View latest rows"
                        : "Preview table"}
                    </button>
                    {activeSource.kind === "builtin" && workspaceModified && (
                      <button
                        type="button"
                        onClick={handleResetWorkspace}
                        disabled={resettingWorkspace}
                        className="button-feedback inline-flex h-8 items-center gap-1.5 border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset dataset
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!loading &&
                !error &&
                !pendingWrite &&
                !operationResult &&
                results.length === 0 && (
                <div className="border-y border-border bg-popover px-5 py-8 text-center">
                  <p className="text-sm font-medium">No matching rows</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Try adjusting your question or exploring a different field.
                  </p>
                </div>
              )}

              {!loading &&
                !error &&
                !pendingWrite &&
                !operationResult &&
                results.length > 0 && (
                <Results
                  results={results}
                  chartConfig={chartConfig}
                  chartLoading={chartLoading}
                  chartError={chartError}
                  columns={columns}
                  source={activeSource}
                  isPreview={
                    submittedQuestion.startsWith("Preview ") ||
                    submittedQuestion.startsWith("Latest 25 rows in ")
                  }
                  defaultSortNewest={
                    activeSource.kind === "builtin" &&
                    workspaceModified &&
                    !/\border\s+by\b/i.test(activeQuery)
                  }
                />
              )}
            </div>
          </section>
        )}

        {!submitted && (
          <footer className="mt-14 flex flex-col justify-between gap-2 border-t border-border/70 pt-4 text-[10px] uppercase tracking-[0.13em] text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center">
            <span>EchoDB / {sourceLabel}</span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a
                href="https://github.com/adityacodes-root/EchoDB-Natural-Language-to-Query"
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-foreground"
              >
                GitHub
              </a>
              <span aria-hidden="true" className="text-border">
                ·
              </span>
              <a
                href="https://ad1tya.me"
                target="_blank"
                rel="noopener noreferrer"
                className="normal-case tracking-[0.04em] transition-colors hover:text-foreground"
              >
                ad1tya.me
              </a>
            </div>
          </footer>
        )}
      </div>
    </main>
  );
}
