"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import { DATASETS, type DatasetId } from "@/lib/datasets";
import type { ActiveSource } from "@/lib/data-source";
import { Chatbot } from "./chatbot";

export const ChatbotDialog = ({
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
  const [isOpen, setIsOpen] = useState(false);

  const label =
    source?.kind === "builtin"
      ? DATASETS[source.id].label
      : source
        ? source.label
        : datasetId
          ? DATASETS[datasetId].label
          : "this dataset";

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-10 shrink-0 gap-2 rounded-none px-2.5 text-xs font-medium sm:px-3"
        >
          <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Follow-up chat</span>
          <span className="sm:hidden">Chat</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="followup-panel left-auto right-0 top-0 grid h-[100dvh] w-full max-w-full min-w-0 translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-none border-y-0 border-l-0 border-r-0 border-border p-0 shadow-xl sm:max-w-[480px] sm:rounded-none sm:border-l">
        <DialogHeader className="min-w-0 border-b border-border bg-background px-5 py-4 pr-14 text-left">
          <DialogTitle className="font-serif text-lg font-normal tracking-tight">
            Follow-up chat
          </DialogTitle>
          <DialogDescription className="truncate text-xs leading-5">
            Multi-turn context active · {label}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 min-w-0 overflow-hidden p-3 sm:p-4">
          <Chatbot
            datasetId={datasetId}
            source={source}
            onWorkspaceModified={onWorkspaceModified}
            onOpenSql={
              onOpenSql
                ? (sql, question) => {
                    setIsOpen(false);
                    onOpenSql(sql, question);
                  }
                : undefined
            }
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
