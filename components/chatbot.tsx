"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Loader2, Send, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { handleChatbotQuery } from "@/app/actions";
import { DATASETS, type DatasetId } from "@/lib/datasets";
import { toSourceRef, type ActiveSource } from "@/lib/data-source";

type Message = {
  role: "user" | "assistant";
  content: string;
};

const GENERIC_CHAT_SUGGESTIONS = [
  "How many rows are in this dataset?",
  "Preview the first 10 rows.",
  "Summarize the main numeric columns.",
];

export const Chatbot = ({
  datasetId,
  source,
}: {
  datasetId?: DatasetId;
  source?: ActiveSource;
}) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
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
  const sourceRef = source
    ? toSourceRef(source)
    : datasetId ?? "unicorns";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || loading) return;

    setInput("");
    setMessages((current) => [...current, { role: "user", content: question }]);
    setLoading(true);

    try {
      const answer = await handleChatbotQuery(question, sourceRef);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer },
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
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden border border-border bg-popover">
      <div
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5"
        aria-live="polite"
        aria-label="Conversation"
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[350px] flex-col justify-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-primary">
              Continue the query
            </p>
            <h3 className="mt-3 font-serif text-2xl tracking-tight">
              One more thing?
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Ask a follow-up about {label.toLowerCase()}.
            </p>
            <div className="mt-7 border-t border-border">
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
                  <span className="flex-1">{question}</span>
                  <ArrowUpRight
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMessages([])}
                className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear conversation
              </Button>
            </div>
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex ${
                  message.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div className="max-w-[88%]">
                  <p className="mb-1 px-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {message.role === "user" ? "Question" : "Response"}
                  </p>
                  <div
                    className={`border-l-2 px-3.5 py-2 text-sm leading-6 ${
                      message.role === "user"
                        ? "border-primary/70 text-foreground"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    {message.content}
                  </div>
                </div>
              </div>
            ))}
          </>
        )}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Looking through the dataset...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-border bg-background p-3"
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
