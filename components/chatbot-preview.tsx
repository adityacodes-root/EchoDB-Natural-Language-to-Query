"use client";

import { useMemo, useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Result } from "@/lib/types";

function toNumeric(value: Result[string]): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed && /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function truncate(text: string, max = 16): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function formatCell(value: Result[string]): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.00$/, "");
  }
  return String(value);
}

export function ChatbotPreview({
  rows,
  columns,
  totalCount,
}: {
  rows: Result[];
  columns: string[];
  totalCount?: number;
}) {
  const [mode, setMode] = useState<"table" | "chart">("table");

  const chartMeta = useMemo(() => {
    if (rows.length < 2 || columns.length < 2) return null;

    // Pick first non-id numeric column as metric and first string column (or first non-metric column) as label
    const valueKey = columns.find((col) => {
      if (/^id$|_id$/i.test(col)) return false;
      const numericHits = rows.slice(0, 12).filter((r) => toNumeric(r[col]) !== null).length;
      return numericHits >= Math.min(2, rows.length);
    });
    if (!valueKey) return null;

    const labelKey =
      columns.find(
        (col) =>
          col !== valueKey &&
          rows.slice(0, 6).some((r) => typeof r[col] === "string" && r[col]!.trim() !== ""),
      ) ?? columns.find((col) => col !== valueKey);
    if (!labelKey) return null;

    const data = rows.slice(0, 12).map((row) => ({
      label: truncate(String(row[labelKey] ?? "—"), 18),
      fullLabel: String(row[labelKey] ?? "—"),
      value: toNumeric(row[valueKey]) ?? 0,
    }));

    return { labelKey, valueKey, data };
  }, [rows, columns]);

  const total = totalCount ?? rows.length;
  const visibleColumns = columns.slice(0, 6);

  return (
    <div className="mt-2.5 w-full min-w-0 border border-border bg-popover">
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-background/60 px-2.5 py-1.5">
        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
          {total > rows.length
            ? `First ${rows.length} of ${total.toLocaleString()} rows`
            : `${rows.length.toLocaleString()} rows`}
          {columns.length > visibleColumns.length &&
            ` · ${visibleColumns.length}/${columns.length} cols`}
        </span>
        {chartMeta && (
          <div className="inline-flex items-center gap-0.5" role="group" aria-label="Preview mode">
            <button
              type="button"
              aria-pressed={mode === "table"}
              onClick={() => setMode("table")}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium ${
                mode === "table"
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3 w-3" aria-hidden="true" />
              Table
            </button>
            <button
              type="button"
              aria-pressed={mode === "chart"}
              onClick={() => setMode("chart")}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium ${
                mode === "chart"
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 className="h-3 w-3" aria-hidden="true" />
              Chart
            </button>
          </div>
        )}
      </div>

      {mode === "chart" && chartMeta ? (
        <div className="px-2 pb-2 pt-3">
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartMeta.data}
                layout="vertical"
                margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={92}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--accent) / 0.5)" }}
                  contentStyle={{
                    backgroundColor: "hsl(var(--background))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 0,
                    fontSize: 11,
                  }}
                  formatter={(value: number | string) => [
                    String(value),
                    chartMeta.valueKey.replace(/_/g, " "),
                  ]}
                  labelFormatter={(_, payload) =>
                    String(payload?.[0]?.payload?.fullLabel ?? "")
                  }
                />
                <Bar dataKey="value" fill="hsl(var(--chart-1))" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {rows.length > chartMeta.data.length && (
            <p className="mt-1 text-right font-mono text-[9px] text-muted-foreground">
              Top {chartMeta.data.length} shown ·{" "}
              {chartMeta.valueKey.replace(/_/g, " ")}
            </p>
          )}
        </div>
      ) : (
        <div className="max-h-56 w-full overflow-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="sticky top-0 bg-background">
              <tr className="border-b border-border">
                {visibleColumns.map((col) => (
                  <th
                    key={col}
                    className="whitespace-nowrap px-2.5 py-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                  >
                    {col.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-accent/40">
                  {visibleColumns.map((col) => {
                    const text = formatCell(row[col]);
                    const isNum = toNumeric(row[col]) !== null;
                    return (
                      <td
                        key={col}
                        title={text}
                        className={`max-w-[140px] truncate px-2.5 py-1.5 text-foreground ${
                          isNum ? "font-mono text-[10px] tabular-nums" : ""
                        }`}
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
