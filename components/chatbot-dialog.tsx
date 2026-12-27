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
import { Chatbot } from "./chatbot";
import { useState } from "react";
import type { DatasetId } from "@/lib/datasets";
import type { ActiveSource } from "@/lib/data-source";

export const ChatbotDialog = ({
  datasetId,
  source,
}: {
  datasetId?: DatasetId;
  source?: ActiveSource;
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-10 gap-2 rounded-none px-3 text-xs font-medium"
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          <span>Follow-up chat</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="followup-panel left-auto right-0 top-0 grid-rows-[auto_minmax(0,1fr)] h-[100dvh] w-full max-w-[440px] translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-none border-y-0 border-r-0 border-l border-border p-0 shadow-xl sm:rounded-none">
        <DialogHeader className="border-b border-border bg-background px-5 py-5 pr-14 text-left">
          <DialogTitle className="text-base font-semibold">
            Follow-up chat
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            Ask another question about this dataset.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 p-4">
          <Chatbot datasetId={datasetId} source={source} />
        </div>
      </DialogContent>
    </Dialog>
  );
};
