"use client";

import { useRef, useState } from "react";
import { Database, Loader2, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { connectExternalPostgres } from "@/app/actions";
import type { CsvDatasetSummary, ExternalTableInfo } from "@/lib/data-source";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type ConnectSourceDialogProps = {
  onCsvUploaded: (dataset: CsvDatasetSummary) => void;
  onPostgresConnected: (connection: {
    label: string;
    allowWrites: boolean;
    tables: ExternalTableInfo[];
    selectedTables: string[];
  }) => void;
};

export function ConnectSourceDialog({
  onCsvUploaded,
  onPostgresConnected,
}: ConnectSourceDialogProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"csv" | "postgres">("csv");

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [url, setUrl] = useState("");
  const [ssl, setSsl] = useState(true);
  const [sslRejectUnauthorized, setSslRejectUnauthorized] = useState(false);
  const [allowWrites, setAllowWrites] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<{
    label: string;
    allowWrites: boolean;
    tables: ExternalTableInfo[];
  } | null>(null);
  const [selectedTables, setSelectedTables] = useState<string[]>([]);

  const resetDialogState = () => {
    setUploadError(null);
    setConnectError(null);
    setDiscovered(null);
    setSelectedTables([]);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/datasets/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Upload failed.");
      }
      onCsvUploaded(data.dataset);
      toast.success(
        `Imported "${data.dataset.label}" (${data.dataset.rowCount.toLocaleString()} rows).`,
      );
      setOpen(false);
      resetDialogState();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConnect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!url.trim() || connecting) return;

    setConnecting(true);
    setConnectError(null);
    setDiscovered(null);

    try {
      const result = await connectExternalPostgres({
        url: url.trim(),
        ssl,
        sslRejectUnauthorized,
        allowWrites,
      });
      if (!result.ok) {
        setConnectError(result.error);
        return;
      }
      const { label, allowWrites: resolvedAllowWrites, tables } = result;
      setUrl("");
      const defaultSelected = tables.slice(0, 10).map((t) => t.tableName);
      if (tables.length === 1) {
        onPostgresConnected({
          label,
          allowWrites: resolvedAllowWrites,
          tables,
          selectedTables: [tables[0].tableName],
        });
        toast.success(`Connected to ${label}.`);
        setOpen(false);
        resetDialogState();
        return;
      }
      setDiscovered({ label, allowWrites: resolvedAllowWrites, tables });
      setSelectedTables(defaultSelected);
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : "Could not connect to database.",
      );
    } finally {
      setConnecting(false);
    }
  };

  const toggleTable = (tableName: string) => {
    setSelectedTables((current) =>
      current.includes(tableName)
        ? current.filter((name) => name !== tableName)
        : [...current, tableName],
    );
  };

  const handleConfirmTables = () => {
    if (!discovered || selectedTables.length === 0) return;
    onPostgresConnected({ ...discovered, selectedTables });
    toast.success(
      `Connected to ${discovered.label} (${selectedTables.length} ${
        selectedTables.length === 1 ? "table" : "tables"
      }).`,
    );
    setOpen(false);
    resetDialogState();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetDialogState();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="button-feedback inline-flex shrink-0 items-center gap-1 border border-border bg-popover px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-accent/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-3 w-3 text-primary" aria-hidden="true" />
          <span>Add data</span>
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-none p-0 sm:w-full">
        <DialogHeader className="border-b border-border px-5 py-5 pr-12 text-left">
          <DialogTitle className="text-base font-semibold">
            Query your own data
          </DialogTitle>
          <DialogDescription className="text-xs leading-5">
            Upload a CSV into your private sandbox or connect a PostgreSQL
            database.
          </DialogDescription>
        </DialogHeader>

        <div className="flex shrink-0 flex-nowrap overflow-x-auto border-b border-border bg-background/60 px-4 sm:px-5">
          <button
            type="button"
            onClick={() => {
              setTab("csv");
              resetDialogState();
            }}
            className={`inline-flex h-10 shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3 text-xs font-medium ${
              tab === "csv"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("postgres");
              resetDialogState();
            }}
            className={`inline-flex h-10 shrink-0 whitespace-nowrap items-center gap-2 border-b-2 px-3 text-xs font-medium ${
              tab === "postgres"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Connect PostgreSQL
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
          {tab === "csv" ? (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-border bg-background px-6 py-10 text-center transition-colors hover:border-primary/60">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  disabled={uploading}
                  className="sr-only"
                  onChange={(event) =>
                    void handleFileChange(event.target.files?.[0])
                  }
                />
                {uploading ? (
                  <Loader2
                    className="h-5 w-5 animate-spin text-primary"
                    aria-hidden="true"
                  />
                ) : (
                  <Upload
                    className="h-5 w-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <span className="text-sm font-medium">
                  {uploading ? "Importing CSV…" : "Choose a CSV file"}
                </span>
                <span className="text-xs text-muted-foreground">
                  Up to 5 MB, 25,000 rows, 60 columns. Stored in your private
                  7-day sandbox with full CRUD support.
                </span>
              </label>

              {uploadError && (
                <p
                  role="alert"
                  className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  {uploadError}
                </p>
              )}

              <div className="space-y-1.5 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">
                <p>
                  Need a dataset? Try{" "}
                  <a
                    href="https://www.kaggle.com/datasets"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Kaggle
                  </a>
                  , or export a table from your own database.
                </p>
                <p>
                  From local Postgres:{" "}
                  <code className="break-all bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">
                    \copy table_name TO &apos;data.csv&apos; CSV HEADER
                  </code>
                </p>
                <p>
                  From SQLite:{" "}
                  <code className="break-all bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">
                    sqlite3 -header -csv db.sqlite &quot;SELECT * FROM table_name;&quot; &gt; data.csv
                  </code>
                </p>
              </div>
            </div>
          ) : discovered ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{discovered.label}</p>
                  <p className="text-xs text-muted-foreground">
                    Choose which tables to expose for querying (
                    {selectedTables.length} selected).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTables(
                      selectedTables.length === discovered.tables.length
                        ? []
                        : discovered.tables.map((t) => t.tableName),
                    )
                  }
                  className="text-xs text-primary hover:underline"
                >
                  {selectedTables.length === discovered.tables.length
                    ? "Clear"
                    : "Select all"}
                </button>
              </div>
              <div className="max-h-60 space-y-1.5 overflow-y-auto border border-border bg-background p-3">
                {discovered.tables.map((table) => (
                  <label
                    key={table.tableName}
                    className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs"
                  >
                    <span className="flex items-center gap-2 font-mono">
                      <input
                        type="checkbox"
                        checked={selectedTables.includes(table.tableName)}
                        onChange={() => toggleTable(table.tableName)}
                        className="accent-primary"
                      />
                      {table.tableName}
                    </span>
                    <span className="text-muted-foreground">
                      {table.fields.length} cols
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetDialogState}
                  className="h-9 rounded-none text-xs"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirmTables}
                  disabled={selectedTables.length === 0}
                  className="h-9 rounded-none text-xs"
                >
                  Use database
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConnect} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  PostgreSQL connection URL
                </span>
                <Input
                  type="password"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="postgresql://readonly:pass@host:5432/db"
                  autoComplete="off"
                  required
                  className="h-10 rounded-none font-mono text-xs"
                />
                <span className="block text-[11px] leading-4 text-muted-foreground">
                  Works with hosted PostgreSQL (Supabase, Neon, Render, RDS).
                  For a local database, export a table to CSV and use{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setTab("csv");
                      resetDialogState();
                    }}
                    className="text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Upload CSV
                  </button>
                  .
                </span>
              </label>

              <div className="space-y-2 text-xs text-muted-foreground">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={ssl}
                    onChange={(event) => setSsl(event.target.checked)}
                    className="accent-primary"
                  />
                  Require TLS/SSL connection
                </label>
                {ssl && (
                  <label className="ml-5 flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={sslRejectUnauthorized}
                      onChange={(event) =>
                        setSslRejectUnauthorized(event.target.checked)
                      }
                      className="accent-primary"
                    />
                    Verify server certificate
                  </label>
                )}
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowWrites}
                    onChange={(event) => setAllowWrites(event.target.checked)}
                    className="accent-primary"
                  />
                  Allow INSERT / UPDATE / DELETE (read-only by default)
                </label>
              </div>

              <p className="border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">
                Credentials stay in your browser session for 24 hours. Table
                schemas are used to write SQL, and a small row sample is used
                for charts and chat replies.
              </p>

              {connectError && (
                <p
                  role="alert"
                  className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  {connectError}
                </p>
              )}

              <Button
                type="submit"
                disabled={!url.trim() || connecting}
                className="h-10 w-full gap-2 rounded-none text-xs"
              >
                {connecting && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                {connecting ? "Connecting…" : "Connect & inspect schema"}
              </Button>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
