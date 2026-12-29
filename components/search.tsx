import { ArrowUp, Loader2 } from "lucide-react";
import { Button } from "./ui/button";

interface SearchProps {
  handleSubmit: (suggestion?: string) => Promise<void>;
  inputValue: string;
  setInputValue: (value: string) => void;
  loading: boolean;
  datasetLabel: string;
  placeholder: string;
}

export function Search({
  handleSubmit,
  inputValue,
  setInputValue,
  loading,
  datasetLabel,
  placeholder,
}: SearchProps) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section aria-label="Query composer" className="mt-6 w-full sm:mt-8">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">
        Your question
      </p>
      <div className="border-y border-border bg-popover focus-within:border-primary/60">
        <textarea
          aria-label={`Ask a question about ${datasetLabel}`}
          className="min-h-[96px] w-full resize-y border-0 bg-transparent px-4 py-4 text-base leading-7 text-foreground outline-none placeholder:text-muted-foreground/75 focus:ring-0 sm:min-h-[84px]"
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={500}
          rows={2}
          disabled={loading}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-3 py-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <p className="hidden sm:block">
              <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">Enter</kbd>
              <span className="ml-1.5">to run</span>
              <span className="mx-2 text-border">·</span>
              <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">Shift + Enter</kbd>
              <span className="ml-1.5 hidden sm:inline">for a new line</span>
            </p>
            {inputValue.length >= 400 && (
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  inputValue.length >= 500 ? "text-destructive" : "text-muted-foreground"
                }`}
              >
                {inputValue.length}/500
              </span>
            )}
          </div>
          <Button
            type="button"
            onClick={() => handleSubmit()}
            disabled={!inputValue.trim() || loading}
            className="h-11 w-full gap-2 rounded-none px-4 sm:h-10 sm:w-auto"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{loading ? "Working" : "Run query"}</span>
          </Button>
        </div>
      </div>
    </section>
  );
}
