"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clipboard,
  Code2,
  Loader2,
  Send,
  Table2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ChatbotPreview } from "./chatbot-preview";
import { handleChatbotQuery, runGenerateSQLQuery } from "@/app/actions";
import { DATASETS, type DatasetId } from "@/lib/datasets";
import { toSourceRef, type ActiveSource } from "@/lib/data-source";
import type { ChatTurn, Result } from "@/lib/types";

type PendingChatWrite = {
  sql: string;
  operation: string;
  missingWhere: boolean;
};

type Message = ChatTurn & {
  autoFixed?: boolean;
  rowCount?: number;
  truncated?: boolean;
  rows?: Result[];
  columns?: string[];
  pendingWrite?: PendingChatWrite;
};

const GENERIC_CHAT_SUGGESTIONS = [
  "How many rows are in this dataset?",
  "Preview the first 10 rows.",
  "Summarize the main numeric columns.",
];

export const Chatbot = ({
  datasetId,
  source,
  onWorkspaceModified,
  onOpenSql,
}: {
  datasetId?: DatasetId;
  source?: ActiveSource;
  onWorkspaceModified?: () => void;
  onOpenSql?: (sql: string, question?: string) => void;
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [openSqlIndex, setOpenSqlIndex] = useState<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pendingOpenRef = useRef(false);

  const builtin =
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
          : "this dataset";
  const suggestedQuestions = builtin
    ? builtin.suggestions.slice(0, 3).map(({ query }) => query)
    : GENERIC_CHAT_SUGGESTIONS;
  const sourceRef = source ? toSourceRef(source) : datasetId ?? "unicorns";

  useEffect(() => {
    if (
      pendingOpenRef.current &&
      messages.length > 0 &&
      messages[messages.length - 1].pendingWrite
    ) {
      setOpenSqlIndex(messages.length - 1);
      pendingOpenRef.current = false;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleCopySql = async (sql: string, index: number) => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      toast.error("Could not copy SQL.");
    }
  };

  const handleConfirmChatWrite = async (index: number, pending: PendingChatWrite) => {
    if (loading) return;
    setLoading(true);
    try {
      const outcome = await runGenerateSQLQuery(pending.sql, sourceRef);
      if (!outcome.ok) {
        setMessages((current) =>
          current.map((msg, i) =>
            i === index
              ? { ...msg, content: outcome.error, pendingWrite: undefined }
              : msg,
          ),
        );
        return;
      }
      const result = outcome.result;
      onWorkspaceModified?.();
      const summary = Array.isArray(result)
        ? `${pending.operation} completed (${result.length} ${result.length === 1 ? "row" : "rows"} returned).`
        : `${result.operation} completed${
            result.affectedRows !== null
              ? ` · ${result.affectedRows} ${result.affectedRows === 1 ? "row" : "rows"} affected`
              : ""
          }. ${result.message}.`;
      setMessages((current) =>
        current.map((msg, i) =>
          i === index
            ? { ...msg, content: summary, pendingWrite: undefined }
            : msg,
        ),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not execute that query.";
      setMessages((current) =>
        current.map((msg, i) =>
          i === index
            ? { ...msg, content: message, pendingWrite: undefined }
            : msg,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancelChatWrite = (index: number) => {
    setMessages((current) =>
      current.map((msg, i) =>
        i === index
          ? {
              ...msg,
              content: "Cancelled—no changes were made.",
              pendingWrite: undefined,
            }
          : msg,
      ),
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || loading) return;

    const history: ChatTurn[] = messages.slice(-6).map(({ role, content, sql }) => ({
      role,
      content,
      ...(sql ? { sql } : {}),
    }));

    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setLoading(true);

    try {
      const response = await handleChatbotQuery(question, sourceRef, history);
      if (response.pendingWrite) {
        pendingOpenRef.current = true;
      }
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: response.answer,
          ...(response.sql ? { sql: response.sql } : {}),
          ...(response.autoFixed ? { autoFixed: true } : {}),
          ...(response.rowCount !== undefined ? { rowCount: response.rowCount } : {}),
          ...(response.truncated ? { truncated: true } : {}),
          ...(response.rows && response.columns
            ? { rows: response.rows, columns: response.columns }
            : {}),
          ...(response.pendingWrite ? { pendingWrite: response.pendingWrite } : {}),
        },
      ]);
    } catch (error) {
      console.error("Failed to answer data question:", error);
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: "I couldn't complete that query. Check the connection and try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-[380px] w-full min-w-0 flex-col overflow-hidden border border-border bg-popover">
      {messages.length > 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/60 px-3.5 py-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {Math.ceil(messages.length / 2)}{" "}
            {Math.ceil(messages.length / 2) === 1 ? "turn" : "turns"}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setMessages([]);
              setOpenSqlIndex(null);
            }}
            className="h-7 gap-1.5 rounded-none px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear
          </Button>
        </div>
      )}

      <div
        className="min-h-0 w-full min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4"
        aria-live="polite"
        aria-label="Conversation"
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[320px] flex-col justify-center px-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-primary">
              Continue the query
            </p>
            <h3 className="mt-3 font-serif text-2xl tracking-tight text-foreground">
              One more thing?
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Ask a follow-up about {label.toLowerCase()}—previous turns stay in
              context so you can refine filters or sorting.
            </p>
            <div className="mt-6 border-t border-border">
              {suggestedQuestions.map((question, index) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => setInput(question)}
                  className="group flex w-full items-start gap-3 border-b border-border py-3 text-left text-xs leading-5 text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="pt-0.5 font-mono text-[10px] text-muted-foreground">
                    0{index + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{question}</span>
                  <ArrowUpRight
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`flex w-full min-w-0 ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`min-w-0 ${
                  message.role === "user" ? "max-w-[85%]" : "w-full max-w-[96%]"
                }`}
              >
                <p
                  className={`mb-1 px-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                    message.role === "user"
                      ? "text-right text-primary/80"
                      : "text-muted-foreground"
                  }`}
                >
                  {message.role === "user" ? "You" : "EchoDB"}
                </p>
                <div
                  className={`min-w-0 whitespace-pre-wrap break-words border-l-2 px-3.5 py-2.5 text-[13.5px] leading-[1.65] text-foreground ${
                    message.role === "user"
                      ? "border-primary bg-primary/[0.08]"
                      : message.pendingWrite
                        ? "border-primary bg-primary/[0.06]"
                        : "border-border bg-background/70"
                  }`}
                >
                  {message.content}
                  {message.pendingWrite && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={loading}
                        onClick={() =>
                          void handleConfirmChatWrite(index, message.pendingWrite!)
                        }
                        className="h-8 rounded-none px-3 text-xs"
                      >
                        Run {message.pendingWrite.operation}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() => handleCancelChatWrite(index)}
                        className="h-8 rounded-none px-3 text-xs"
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
                {message.role === "assistant" &&
                  message.rows &&
                  message.columns &&
                  message.rows.length > 1 && (
                    <ChatbotPreview
                      rows={message.rows}
                      columns={message.columns}
                      totalCount={message.rowCount}
                    />
                  )}
                {message.role === "assistant" && message.sql && (
                  <div className="mt-1.5 w-full min-w-0">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenSqlIndex((current) =>
                            current === index ? null : index,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-primary"
                      >
                        <Code2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{openSqlIndex === index ? "Hide SQL" : "View SQL"}</span>
                        {message.autoFixed && (
                          <span className="text-[9px] uppercase tracking-[0.12em] text-primary">
                            · auto-fixed
                          </span>
                        )}
                      </button>
                      {onOpenSql && !message.pendingWrite && (
                        <button
                          type="button"
                          onClick={() => {
                            const prevUser = messages[index - 1];
                            onOpenSql(
                              message.sql!,
                              prevUser?.role === "user" ? prevUser.content : undefined,
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-primary"
                        >
                          <Table2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>
                            {message.rowCount && message.rowCount > 1
                              ? `Open in table (${message.rowCount.toLocaleString()})`
                              : "Open in table"}
                          </span>
                        </button>
                      )}
                    </div>
                    {openSqlIndex === index && (
                      <div className="mt-1.5 w-full min-w-0 overflow-hidden border border-border bg-background">
                        <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-popover/60 px-2.5 py-1.5">
                          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
                            PostgreSQL
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopySql(message.sql!, index)}
                            className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary"
                          >
                            {copiedIndex === index ? (
                              <Check className="h-3 w-3 text-primary" aria-hidden="true" />
                            ) : (
                              <Clipboard className="h-3 w-3" aria-hidden="true" />
                            )}
                            {copiedIndex === index ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <pre className="max-h-48 w-full overflow-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-[11px] leading-5 text-foreground">
                          <code>{message.sql}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="flex items-center gap-2 border-l-2 border-primary/50 bg-background/50 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
            Querying {label.toLowerCase()}…
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-2 border-t border-border bg-background p-3"
      >
        <Input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask a follow-up question..."
          aria-label="Ask a follow-up question"
          maxLength={500}
          disabled={loading}
          className="h-10 min-w-0 flex-1 rounded-none border-x-0 border-t-0 border-border bg-transparent text-sm shadow-none focus-visible:ring-primary"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Send question"
          disabled={loading || !input.trim()}
          className="h-10 w-10 shrink-0 rounded-none"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </form>
    </div>
  );
};
