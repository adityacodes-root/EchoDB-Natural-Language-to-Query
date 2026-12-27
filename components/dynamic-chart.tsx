"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  Area,
  AreaChart,
  Pie,
  PieChart,
  Scatter,
  ScatterChart,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  Label,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Config, Result } from "@/lib/types";
import { transformDataForMultiLineChart } from "@/lib/rechart-format";

type ChartType = Config["type"];

const CHART_TYPE_OPTIONS: { value: ChartType; label: string }[] = [
  { value: "bar", label: "Bar" },
  { value: "horizontalBar", label: "Horizontal" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
  { value: "pie", label: "Pie" },
  { value: "scatter", label: "Scatter" },
];

const COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--chart-6))",
  "hsl(var(--chart-7))",
  "hsl(var(--chart-8))",
];

function toTitleCase(str: string): string {
  return str
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function truncateLabel(value: unknown, maxLength = 18): string {
  const text = String(value ?? "");
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

function getMaxTickLength(
  data: Result[],
  key: string,
  maxLength: number,
): number {
  return data.reduce((longest, row) => {
    const label = truncateLabel(row[key], maxLength);
    return Math.max(longest, label.length);
  }, 0);
}

function shouldAngleLabels(
  data: Result[],
  xKey: string,
): boolean {
  const maxLen = getMaxTickLength(data, xKey, 18);
  return data.length > 6 || maxLen > 10 || (data.length > 4 && maxLen > 7);
}

function getAngledXAxisHeight(
  data: Result[],
  xKey: string,
): number {
  const maxLen = getMaxTickLength(data, xKey, 18);
  return Math.min(115, Math.max(58, Math.round(maxLen * 5.2 + 18)));
}

function hasNumericColumn(data: Result[], key: string | undefined): boolean {
  if (!key) return false;
  return data.some((row) => typeof row[key] === "number" && Number.isFinite(row[key]));
}

function formatCompactNumber(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Intl.NumberFormat("en", {
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2,
      notation: Math.abs(value) >= 10000 ? "compact" : "standard",
    }).format(value);
  }
  return String(value ?? "");
}

function findLabelKey(data: Result[], excludeKeys: string[]): string | undefined {
  const sample = data[0];
  if (!sample) return undefined;
  return Object.keys(sample).find(
    (key) => !excludeKeys.includes(key) && typeof sample[key] === "string",
  );
}

function ScatterTooltip({
  active,
  payload,
  xKey,
  yKey,
  labelKey,
}: {
  active?: boolean;
  payload?: Array<{ payload: Result }>;
  xKey: string;
  yKey: string;
  labelKey?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const title = labelKey ? String(point[labelKey] ?? "") : null;

  return (
    <div className="grid min-w-[9rem] gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      {title && <p className="font-medium text-foreground">{title}</p>}
      <div className="grid gap-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{toTitleCase(xKey)}</span>
          <span className="font-mono font-medium tabular-nums text-foreground">
            {formatCompactNumber(point[xKey])}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{toTitleCase(yKey)}</span>
          <span className="font-mono font-medium tabular-nums text-foreground">
            {formatCompactNumber(point[yKey])}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DynamicChart({
  chartData,
  chartConfig,
}: {
  chartData: Result[];
  chartConfig: Config;
}) {
  const [selectedType, setSelectedType] = useState<ChartType>(chartConfig.type);
  const [isCompact, setIsCompact] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedType(chartConfig.type);
  }, [chartConfig]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? el.clientWidth;
      setIsCompact(width < 520);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const parsedData = useMemo(() => {
    if (!chartData) return [];
    return chartData.map((item) => {
      const parsedItem: Result = {};
      for (const [key, value] of Object.entries(item)) {
        if (typeof value === "number") {
          parsedItem[key] = value;
          continue;
        }
        const trimmed = typeof value === "string" ? value.trim() : "";
        const numericValue =
          trimmed !== "" && /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)
            ? Number(trimmed)
            : Number.NaN;
        parsedItem[key] =
          value === null || value === "" || Number.isNaN(numericValue)
            ? value
            : numericValue;
      }
      return parsedItem;
    });
  }, [chartData]);

  const primaryYKey = chartConfig.yKeys[0];
  const canRenderPie =
    hasNumericColumn(parsedData, primaryYKey) &&
    parsedData.every(
      (row) =>
        row[primaryYKey] === null ||
        row[primaryYKey] === undefined ||
        (typeof row[primaryYKey] === "number" && Number(row[primaryYKey]) >= 0),
    );
  const canRenderScatter =
    hasNumericColumn(parsedData, chartConfig.xKey) &&
    hasNumericColumn(parsedData, primaryYKey);

  const limitedData = useMemo(() => {
    if (selectedType === "bar" || selectedType === "horizontalBar") {
      return parsedData.slice(0, 20);
    }
    if (selectedType === "pie") {
      return parsedData.slice(0, 12);
    }
    return parsedData;
  }, [parsedData, selectedType]);

  const scatterLabelKey = useMemo(
    () => findLabelKey(parsedData, [chartConfig.xKey, primaryYKey]),
    [parsedData, chartConfig.xKey, primaryYKey],
  );

  const angleXAxis = shouldAngleLabels(limitedData, chartConfig.xKey);
  const angledXAxisHeight = getAngledXAxisHeight(limitedData, chartConfig.xKey);
  const maxTickChars = isCompact ? 11 : 18;
  const horizontalMaxChars = isCompact ? 14 : 24;
  const horizontalLabelWidth = useMemo(() => {
    const maxLen = getMaxTickLength(limitedData, chartConfig.xKey, horizontalMaxChars);
    return Math.min(isCompact ? 120 : 185, Math.max(isCompact ? 68 : 90, Math.round(maxLen * 6.5 + 14)));
  }, [limitedData, chartConfig.xKey, isCompact, horizontalMaxChars]);

  const chartHeight = useMemo(() => {
    if (selectedType === "horizontalBar") {
      return Math.max(300, Math.min(580, limitedData.length * (isCompact ? 28 : 30) + 84));
    }
    if (selectedType === "pie") {
      return isCompact ? 300 : 360;
    }
    return angleXAxis ? (isCompact ? 360 : 420) : isCompact ? 300 : 340;
  }, [selectedType, limitedData.length, angleXAxis, isCompact]);

  const renderChart = () => {
    if (!parsedData.length || !chartConfig) return <div>No chart data</div>;

    switch (selectedType) {
      case "bar": {
        const xAxisHeight = angleXAxis ? angledXAxisHeight : 32;
        return (
          <BarChart
            data={limitedData}
            margin={{ top: 12, right: 16, bottom: 28, left: 16 }}
          >
            <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey={chartConfig.xKey}
              axisLine={false}
              tickLine={false}
              interval={0}
              height={xAxisHeight}
              tickMargin={angleXAxis ? 6 : 8}
              angle={angleXAxis ? -40 : 0}
              textAnchor={angleXAxis ? "end" : "middle"}
              tickFormatter={(value) => truncateLabel(value, maxTickChars)}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: isCompact ? 10 : 11 }}
            >
              <Label
                value={toTitleCase(chartConfig.xKey)}
                position="insideBottom"
                offset={-18}
                style={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
            </XAxis>
            <YAxis
              width={64}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(primaryYKey)}
                angle={-90}
                position="insideLeft"
                offset={-6}
                style={{
                  textAnchor: "middle",
                  fill: "hsl(var(--muted-foreground))",
                  fontSize: 11,
                }}
              />
            </YAxis>
            <ChartTooltip content={<ChartTooltipContent />} />
            {(chartConfig.legend || chartConfig.yKeys.length > 1) && (
              <Legend
                verticalAlign="top"
                wrapperStyle={{ fontSize: 11, paddingBottom: 12 }}
              />
            )}
            {chartConfig.yKeys.map((key, index) => (
              <Bar
                key={key}
                dataKey={key}
                fill={COLORS[index % COLORS.length]}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        );
      }

      case "horizontalBar": {
        return (
          <BarChart
            data={limitedData}
            layout="vertical"
            margin={{ top: 12, right: 24, bottom: 28, left: 8 }}
          >
            <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
            <XAxis
              type="number"
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(primaryYKey)}
                position="insideBottom"
                offset={-18}
                style={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
            </XAxis>
            <YAxis
              type="category"
              dataKey={chartConfig.xKey}
              width={horizontalLabelWidth}
              axisLine={false}
              tickLine={false}
              interval={0}
              tickFormatter={(value) => truncateLabel(value, horizontalMaxChars)}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: isCompact ? 10 : 11 }}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            {(chartConfig.legend || chartConfig.yKeys.length > 1) && (
              <Legend
                verticalAlign="top"
                wrapperStyle={{ fontSize: 11, paddingBottom: 12 }}
              />
            )}
            {chartConfig.yKeys.map((key, index) => (
              <Bar
                key={key}
                dataKey={key}
                fill={COLORS[index % COLORS.length]}
                radius={[0, 4, 4, 0]}
              />
            ))}
          </BarChart>
        );
      }

      case "line": {
        const useTransformedData = Boolean(
          chartConfig.multipleLines &&
            chartConfig.measurementColumn &&
            chartConfig.lineCategories?.length,
        );
        const transformed = useTransformedData
          ? transformDataForMultiLineChart(limitedData, chartConfig)
          : null;
        const plotData = transformed ? transformed.data : limitedData;
        const xAxisKey = transformed ? transformed.xAxisField : chartConfig.xKey;
        const seriesKeys = transformed ? transformed.lineFields : chartConfig.yKeys;
        const angleLineX = shouldAngleLabels(plotData, xAxisKey);
        const xAxisHeight = angleLineX
          ? getAngledXAxisHeight(plotData, xAxisKey)
          : 32;

        return (
          <LineChart
            data={plotData}
            margin={{ top: 12, right: 18, bottom: 28, left: 16 }}
          >
            <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey={xAxisKey}
              axisLine={false}
              tickLine={false}
              interval={plotData.length <= 16 ? 0 : "preserveStartEnd"}
              minTickGap={14}
              height={xAxisHeight}
              tickMargin={angleLineX ? 6 : 8}
              angle={angleLineX ? -40 : 0}
              textAnchor={angleLineX ? "end" : "middle"}
              tickFormatter={(value) => truncateLabel(value, maxTickChars)}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: isCompact ? 10 : 11 }}
            >
              <Label
                value={toTitleCase(xAxisKey)}
                position="insideBottom"
                offset={-18}
                style={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
            </XAxis>
            <YAxis
              width={64}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(
                  useTransformedData && chartConfig.measurementColumn
                    ? chartConfig.measurementColumn
                    : primaryYKey,
                )}
                angle={-90}
                position="insideLeft"
                offset={-6}
                style={{
                  textAnchor: "middle",
                  fill: "hsl(var(--muted-foreground))",
                  fontSize: 11,
                }}
              />
            </YAxis>
            <ChartTooltip content={<ChartTooltipContent />} />
            {(chartConfig.legend || seriesKeys.length > 1) && (
              <Legend
                verticalAlign="top"
                wrapperStyle={{ fontSize: 11, paddingBottom: 12 }}
              />
            )}
            {seriesKeys.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                stroke={COLORS[index % COLORS.length]}
                strokeWidth={2}
                dot={plotData.length <= 24 ? { r: 3 } : false}
                activeDot={{ r: 5 }}
              />
            ))}
          </LineChart>
        );
      }

      case "area": {
        const xAxisHeight = angleXAxis ? angledXAxisHeight : 32;
        return (
          <AreaChart
            data={limitedData}
            margin={{ top: 12, right: 18, bottom: 28, left: 16 }}
          >
            <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey={chartConfig.xKey}
              axisLine={false}
              tickLine={false}
              interval={limitedData.length <= 16 ? 0 : "preserveStartEnd"}
              minTickGap={14}
              height={xAxisHeight}
              tickMargin={angleXAxis ? 6 : 8}
              angle={angleXAxis ? -40 : 0}
              textAnchor={angleXAxis ? "end" : "middle"}
              tickFormatter={(value) => truncateLabel(value, maxTickChars)}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: isCompact ? 10 : 11 }}
            >
              <Label
                value={toTitleCase(chartConfig.xKey)}
                position="insideBottom"
                offset={-18}
                style={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
            </XAxis>
            <YAxis
              width={64}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(primaryYKey)}
                angle={-90}
                position="insideLeft"
                offset={-6}
                style={{
                  textAnchor: "middle",
                  fill: "hsl(var(--muted-foreground))",
                  fontSize: 11,
                }}
              />
            </YAxis>
            <ChartTooltip content={<ChartTooltipContent />} />
            {(chartConfig.legend || chartConfig.yKeys.length > 1) && (
              <Legend
                verticalAlign="top"
                wrapperStyle={{ fontSize: 11, paddingBottom: 12 }}
              />
            )}
            {chartConfig.yKeys.map((key, index) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                fill={COLORS[index % COLORS.length]}
                stroke={COLORS[index % COLORS.length]}
                fillOpacity={0.18}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        );
      }

      case "pie": {
        return (
          <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
            <Pie
              data={limitedData}
              dataKey={primaryYKey}
              nameKey={chartConfig.xKey}
              cx="50%"
              cy="48%"
              outerRadius={isCompact ? 80 : 112}
              innerRadius={isCompact ? 32 : 44}
              paddingAngle={1.5}
              label={
                !isCompact && limitedData.length <= 7
                  ? ({ name, percent }) =>
                      `${truncateLabel(name, 16)} (${Math.round((percent ?? 0) * 100)}%)`
                  : false
              }
              labelLine={!isCompact && limitedData.length <= 7}
            >
              {limitedData.map((_, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={COLORS[index % COLORS.length]}
                />
              ))}
            </Pie>
            <ChartTooltip content={<ChartTooltipContent />} />
            <Legend
              wrapperStyle={{ fontSize: 11, paddingTop: 12 }}
              formatter={(value) => truncateLabel(value, 22)}
            />
          </PieChart>
        );
      }

      case "scatter": {
        const numericRows = limitedData.filter(
          (row) =>
            typeof row[chartConfig.xKey] === "number" &&
            typeof row[primaryYKey] === "number",
        );
        return (
          <ScatterChart margin={{ top: 16, right: 20, bottom: 28, left: 16 }}>
            <CartesianGrid stroke="hsl(var(--border))" />
            <XAxis
              type="number"
              dataKey={chartConfig.xKey}
              name={toTitleCase(chartConfig.xKey)}
              height={32}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(chartConfig.xKey)}
                position="insideBottom"
                offset={-18}
                style={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
            </XAxis>
            <YAxis
              type="number"
              dataKey={primaryYKey}
              name={toTitleCase(primaryYKey)}
              width={64}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatCompactNumber}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            >
              <Label
                value={toTitleCase(primaryYKey)}
                angle={-90}
                position="insideLeft"
                offset={-6}
                style={{
                  textAnchor: "middle",
                  fill: "hsl(var(--muted-foreground))",
                  fontSize: 11,
                }}
              />
            </YAxis>
            <ChartTooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={
                <ScatterTooltip
                  xKey={chartConfig.xKey}
                  yKey={primaryYKey}
                  labelKey={scatterLabelKey}
                />
              }
            />
            <Scatter
              name={toTitleCase(primaryYKey)}
              data={numericRows}
              fill={COLORS[0]}
              fillOpacity={0.82}
            />
          </ScatterChart>
        );
      }

      default:
        return <div>Unsupported chart type: {selectedType}</div>;
    }
  };

  const chartLegendConfig = useMemo(
    () =>
      chartConfig.yKeys.reduce(
        (acc, key, index) => {
          acc[key] = {
            label: toTitleCase(key),
            color: COLORS[index % COLORS.length],
          };
          return acc;
        },
        {} as Record<string, { label: string; color: string }>,
      ),
    [chartConfig.yKeys],
  );

  return (
    <div ref={wrapperRef} className="flex w-full min-w-0 flex-col items-center justify-center">
      <div className="mb-4 flex w-full flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 className="min-w-0 flex-1 text-base font-semibold tracking-tight">
          {chartConfig.title}
        </h2>
        <div
          className="inline-flex max-w-full shrink-0 flex-nowrap items-center overflow-x-auto border-b border-border"
          role="group"
          aria-label="Chart type"
        >
          {CHART_TYPE_OPTIONS.map(({ value, label }) => {
            const disabled =
              (value === "pie" && !canRenderPie) ||
              (value === "scatter" && !canRenderScatter);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selectedType === value}
                disabled={disabled}
                onClick={() => setSelectedType(value)}
                title={
                  disabled
                    ? `${label} requires compatible numeric values`
                    : value === chartConfig.type
                      ? `${label} (recommended)`
                      : `Switch to ${label.toLowerCase()} chart`
                }
                className={`button-feedback shrink-0 whitespace-nowrap border-b-2 px-2.5 pb-1.5 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35 ${
                  selectedType === value
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {chartConfig && parsedData.length > 0 && (
        <ChartContainer
          config={chartLegendConfig}
          className="aspect-auto w-full"
          style={{ height: `${chartHeight}px` }}
        >
          {renderChart()}
        </ChartContainer>
      )}

      {selectedType !== "line" &&
        selectedType !== "area" &&
        selectedType !== "scatter" &&
        parsedData.length > limitedData.length && (
          <p className="mt-2 self-end font-mono text-[10px] text-muted-foreground">
            Showing first {limitedData.length} of {parsedData.length} rows
          </p>
        )}

      <div className="w-full">
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          {chartConfig.description}
        </p>
        <p className="mt-2 text-sm font-medium leading-6">
          {chartConfig.takeaway}
        </p>
      </div>
    </div>
  );
}
