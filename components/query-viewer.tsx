"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  Clipboard,
  Code2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { explainQuery } from "@/app/actions";
import type { QueryExplanation } from "@/lib/types";
import type { DatasetId } from "@/lib/datasets";
import type { SourceRef } from "@/lib/data-source";
import { QueryWithTooltips } from "./ui/query-with-tooltips";

export const QueryViewer = ({
  activeQuery,
  inputValue,
  datasetId,
}: {
  activeQuery: string;
  inputValue: string;
  datasetId: DatasetId | SourceRef;
}) => {
  const [expanded, setExpanded] = useState(false);
  const [queryExplanations, setQueryExplanations] = useState<
    QueryExplanation[] | null
  >(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyQuery = async () => {
    try {
      await navigator.clipboard.writeText(activeQuery);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy the SQL query.");
    }
  };

  const handleExplainQuery = async () => {
    setLoadingExplanation(true);
    try {
      const { explanations } = await explainQuery(
        inputValue,
        activeQuery,
        datasetId,
      );
      setQueryExplanations(explanations);
    } catch {
      toast.error("Could not explain this query. Try again.");
    } finally {
      setLoadingExplanation(false);
    }
  };

  if (!activeQuery) return null;

  return (
    <section className="relative w-full shrink-0 border border-border bg-popover sm:w-auto sm:min-w-48">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="button-feedback flex min-h-11 w-full items-center justify-between gap-4 px-3 text-left text-xs font-medium hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Code2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>SQL query</span>
        </span>
        <ChevronDown
          className={`disclosure-chevron h-4 w-4 shrink-0 text-muted-foreground ${
            expanded ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="sql-disclosure-enter border-t border-border sm:absolute sm:right-0 sm:top-full sm:z-20 sm:mt-1 sm:w-[min(40rem,calc(100vw-2rem))] sm:border sm:bg-popover">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              PostgreSQL
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={copyQuery}
                className="button-feedback inline-flex h-8 items-center gap-1.5 px-2 text-xs text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                ) : (
                  <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy SQL"}
              </button>
              <button
                type="button"
                onClick={handleExplainQuery}
                disabled={loadingExplanation}
                className="button-feedback inline-flex h-8 items-center gap-1.5 px-2 text-xs text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {loadingExplanation ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <span className="text-xs" aria-hidden="true">?</span>
                )}
                Explain SQL
              </button>
            </div>
          </div>
          <pre className="max-h-72 overflow-auto border-t border-border bg-background px-4 py-4 font-mono text-xs leading-6 text-foreground">
            <code>
              {queryExplanations?.length ? (
                <QueryWithTooltips
                  query={activeQuery}
                  queryExplanations={queryExplanations}
                />
              ) : (
                activeQuery
              )}
            </code>
          </pre>
        </div>
      )}
    </section>
  );
};
