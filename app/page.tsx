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
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  generateChartConfig,
  generateQuery,
  getDatasetWorkspaceStatus,
  resetDatasetWorkspace,
  runGenerateSQLQuery,
} from "./actions";
import { getSqlWriteOperation, isMissingWhereClause } from "@/lib/security";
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
import {
  DATASETS,
  DATASET_OPTIONS,
  isDatasetId,
  type DatasetId,
} from "@/lib/datasets";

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
  const [datasetId, setDatasetId] = useState<DatasetId>("unicorns");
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
  const requestId = useRef(0);
  const dataset = DATASETS[datasetId];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [submitted]);

  useEffect(() => {
    let active = true;
    getDatasetWorkspaceStatus(datasetId)
      .then(({ modified }) => {
        if (active) setWorkspaceModified(modified);
      })
      .catch(() => {
        if (active) setWorkspaceModified(false);
      });
    return () => {
      active = false;
    };
  }, [datasetId]);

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
    if (resettingWorkspace) return;
    setResettingWorkspace(true);
    try {
      const { reset } = await resetDatasetWorkspace(datasetId);
      setWorkspaceModified(false);
      if (reset) {
        toast.success(`Reset "${dataset.label}" to the original data.`);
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
  ) => {
    setPendingWrite(null);
    setActiveQuery(query);
    setLoading(true);
    setLoadingStep(2);

    try {
      const result = await runGenerateSQLQuery(query, datasetId);
      if (currentRequestId !== requestId.current) return;

      if (isWrite) {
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

      if (result.length > 0) {
        setChartLoading(true);
        try {
          const generation = await generateChartConfig(
            result,
            question,
            datasetId,
          );
          if (currentRequestId === requestId.current) {
            setChartConfig(generation.config);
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
      const query = await generateQuery(question, datasetId);
      if (currentRequestId !== requestId.current) return;
      if (!query.trim()) {
        throw new Error("No SQL query was generated. Try rephrasing your question.");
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

      await executeSql(query, question, currentRequestId, false);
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
      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
        <Header handleClear={handleClear} />

        {!submitted ? (
          <>
            <section className="grid gap-8 border-b border-border pb-8 pt-10 sm:pb-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end lg:gap-12">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                  Data explorations / Dataset
                </p>
                <h1 className="mt-4 max-w-3xl text-balance font-serif text-[40px] font-normal leading-[1.02] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
                  {dataset.label}.
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:mt-5 sm:text-base sm:leading-7">
                  {dataset.description} Ask a question, get the result, and
                  inspect the SQL that produced it.
                </p>
              </div>
              <div>
                <label className="mb-3 block">
                  <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Choose a dataset
                  </span>
                  <select
                    value={datasetId}
                    onChange={(event) => {
                      const nextDatasetId = event.target.value;
                      if (isDatasetId(nextDatasetId)) {
                        setDatasetId(nextDatasetId);
                      }
                    }}
                    disabled={loading}
                    className="h-11 w-full border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    {DATASET_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div
                  className="grid grid-cols-2 border-y border-border lg:grid-cols-1"
                  aria-label="Dataset index"
                >
                  <div className="border-r border-border px-4 py-3 lg:border-b lg:border-r-0 lg:px-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      PostgreSQL table
                    </p>
                    <p className="mt-1 font-mono text-sm font-medium">
                      {dataset.tableName}
                    </p>
                  </div>
                  <div className="px-4 py-3 lg:px-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Fields
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {dataset.fields.length} available
                    </p>
                  </div>
                </div>
                <SchemaExplorer
                  datasetId={datasetId}
                  className="mt-3 w-full"
                />
                {workspaceModified && (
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
              </div>
            </section>

            <Search
              handleSubmit={handleSubmit}
              inputValue={inputValue}
              setInputValue={setInputValue}
              loading={loading}
              datasetLabel={dataset.label}
              placeholder={dataset.suggestions[0]?.query ?? "Ask a question"}
            />
            <SuggestedQueries
              handleSuggestionClick={handleSubmit}
              datasetId={datasetId}
            />
          </>
        ) : (
          <section
            className="query-workspace-enter min-h-[calc(100dvh-5rem)]"
            aria-live="polite"
          >
            <div className="sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              <button
                type="button"
                onClick={returnToQuery}
                className="button-feedback inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to query</span>
              </button>
              <span className="hidden text-xs text-muted-foreground md:block">
                {dataset.label}
              </span>
              <div className="flex items-center gap-2">
                {workspaceModified && (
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
                <ChatbotDialog datasetId={datasetId} />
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
                  placeholder={`Ask another question or run a CRUD command on ${dataset.label.toLowerCase()}…`}
                  aria-label={`Ask another question about ${dataset.label}`}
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
                    datasetId={datasetId}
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
                  <div>
                    <p className="font-medium">The query could not be completed</p>
                    <p className="mt-1 text-muted-foreground">{error}</p>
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
                          ? "Warning: this statement has no WHERE clause and will affect every row in your private workspace copy. "
                          : ""}
                        Changes run in your isolated workspace sandbox—original
                        data stays untouched and you can reset anytime.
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
                  {workspaceModified && (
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
                  datasetId={datasetId}
                />
              )}
            </div>
          </section>
        )}

        {!submitted && (
          <footer className="mt-14 flex flex-col justify-between gap-2 border-t border-border/70 pt-4 text-[10px] uppercase tracking-[0.13em] text-muted-foreground sm:flex-row sm:flex-wrap">
            <span>EchoDB / {dataset.label}</span>
            <span>PostgreSQL · Natural language to SQL</span>
          </footer>
        )}
      </div>
    </main>
  );
}
