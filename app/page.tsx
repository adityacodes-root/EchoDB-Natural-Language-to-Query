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
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import {
  generateChartConfig,
  generateQuery,
  runGenerateSQLQuery,
} from "./actions";
import { Config, Result } from "@/lib/types";
import { Results } from "@/components/results";
import { SuggestedQueries } from "@/components/suggested-queries";
import { QueryViewer } from "@/components/query-viewer";
import { Search } from "@/components/search";
import { Header } from "@/components/header";
import { ChatbotDialog } from "@/components/chatbot-dialog";
import { SchemaExplorer } from "@/components/schema-explorer";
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

export default function Page() {
  const [datasetId, setDatasetId] = useState<DatasetId>("unicorns");
  const [inputValue, setInputValue] = useState("");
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
  const requestId = useRef(0);
  const dataset = DATASETS[datasetId];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [submitted]);

  const clearExistingData = () => {
    setActiveQuery("");
    setResults([]);
    setColumns([]);
    setChartConfig(null);
    setChartError(null);
    setError(null);
    setOperationResult(null);
    setChartLoading(false);
  };

  const handleClear = () => {
    requestId.current += 1;
    setSubmitted(false);
    setInputValue("");
    setLoading(false);
    clearExistingData();
  };

  const returnToQuery = () => {
    requestId.current += 1;
    setSubmitted(false);
    setLoading(false);
    clearExistingData();
  };

  const handleSubmit = async (suggestion?: string) => {
    const question = (suggestion ?? inputValue).trim();
    if (!question || loading) return;

    const currentRequestId = ++requestId.current;
    setInputValue(question);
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

      setActiveQuery(query);
      setLoadingStep(2);
      const result = await runGenerateSQLQuery(query, datasetId);
      if (currentRequestId !== requestId.current) return;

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

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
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
                className="button-feedback inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to query</span>
              </button>
              <span className="hidden text-xs text-muted-foreground sm:block">
                {dataset.label}
              </span>
              <ChatbotDialog datasetId={datasetId} />
            </div>

            <div className="pt-6 sm:pt-8">
              <div className="mb-6 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Your question
                  </p>
                  <h1 className="mt-2 max-w-4xl text-balance text-xl font-medium leading-7 tracking-tight sm:text-2xl">
                    {inputValue}
                  </h1>
                </div>
                {activeQuery && (
                  <QueryViewer
                    activeQuery={activeQuery}
                    inputValue={inputValue}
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

              {!loading && operationResult && (
                <div className="flex items-start gap-3 border-l-2 border-primary bg-primary/5 px-4 py-4 text-sm">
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
              )}

              {!loading && !error && !operationResult && results.length === 0 && (
                <div className="border-y border-border bg-popover px-5 py-8 text-center">
                  <p className="text-sm font-medium">No matching rows</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Try adjusting your question or exploring a different field.
                  </p>
                </div>
              )}

              {!loading && !error && !operationResult && results.length > 0 && (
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
