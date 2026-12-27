"use client";

import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const REPO_URL =
  "https://github.com/adityacodes-root/EchoDB-Natural-Language-to-Query";
const PORTFOLIO_URL = "https://ad1tya.me";

export function HelpDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="About EchoDB"
          title="About EchoDB"
          className="shrink-0 rounded-none text-muted-foreground"
        >
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-1.5rem)] max-w-md flex-col gap-0 overflow-hidden rounded-none p-0 sm:w-full sm:rounded-none">
        <DialogHeader className="border-b border-border px-5 py-4 pr-12 text-left">
          <DialogTitle className="text-sm font-semibold">
            About EchoDB
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            Ask questions about a PostgreSQL database in plain English, inspect
            or edit the SQL it runs, and view results as tables or charts.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs leading-5 text-muted-foreground">
          <ul className="list-disc space-y-1.5 pl-4">
            <li>
              <span className="text-foreground">Built-in datasets</span> run
              edits in your own session schema and can be reset anytime.
            </li>
            <li>
              <span className="text-foreground">Your own data:</span> upload a
              CSV or connect a PostgreSQL database (read-only by default).
            </li>
            <li>
              <span className="text-foreground">Editable SQL:</span> change and
              rerun generated queries directly; simple column or syntax errors
              retry once automatically.
            </li>
            <li>
              <span className="text-foreground">Follow-up chat:</span> keep
              asking questions in the results drawer, with confirmation before
              any write runs.
            </li>
            <li>
              <span className="text-foreground">Preview & charts:</span> preview
              the first 25 rows without calling the model, switch chart types,
              or export CSV, JSON, and PNG.
            </li>
          </ul>

          <p className="border-t border-border pt-3">
            <span className="text-foreground">Shortcuts:</span> Enter to run,
            Shift+Enter for a newline, Ctrl/Cmd+Enter to run edited SQL.
          </p>

          <p>
            External DB credentials stay in your session cookie for 24 hours.
            Table schemas are sent to Gemini to write SQL, and a small row
            sample is used for charts and chat replies.
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span>Built by Aditya</span>
          <div className="flex items-center gap-3">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              GitHub
            </a>
            <a
              href={PORTFOLIO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              ad1tya.me
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
