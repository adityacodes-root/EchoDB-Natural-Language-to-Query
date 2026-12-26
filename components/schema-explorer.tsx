"use client";

import { Columns3 } from "lucide-react";

import { UNICORNS_SCHEMA } from "@/lib/schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type SchemaExplorerProps = {
  className?: string;
};

export function SchemaExplorer({ className }: SchemaExplorerProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={`h-9 justify-between gap-3 rounded-none border border-border px-3 text-xs ${className ?? ""}`}
        >
          <span className="inline-flex items-center gap-2">
            <Columns3 className="h-4 w-4" aria-hidden="true" />
            Explore schema
          </span>
          <span className="font-mono text-muted-foreground">
            {UNICORNS_SCHEMA.length} fields
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] max-w-3xl flex-col gap-0 overflow-hidden rounded-none p-0">
        <DialogHeader className="border-b border-border px-5 py-5 pr-14 text-left">
          <DialogTitle className="text-base font-semibold">
            Explore the data schema
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            Fields in the unicorns table. Query results can also include
            calculated or renamed columns.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {UNICORNS_SCHEMA.map((field) => (
              <article
                key={field.name}
                className="min-w-0 border border-border bg-background p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <code className="text-sm font-semibold text-foreground">
                    {field.name}
                  </code>
                  <span className="max-w-full break-all bg-muted px-2 py-1 font-mono text-[10px] leading-4 text-muted-foreground">
                    {field.sqlType}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  {field.description}
                </p>
                <div className="mt-3 border-t border-border pt-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    Example
                  </p>
                  <p className="mt-1 break-words font-mono text-xs leading-5 text-foreground">
                    {field.example}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
