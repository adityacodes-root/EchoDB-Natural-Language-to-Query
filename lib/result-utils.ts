import type { Result } from "@/lib/types";

export type SortDirection = "asc" | "desc";
export type ColumnFilters = Record<string, string>;

function getNumericValue(value: Result[string] | null | undefined) {
  if (typeof value === "number") {
    return value;
  }

  const text = String(value ?? "").trim();
  return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

function compareValues(
  column: string,
  left: Result[string] | null | undefined,
  right: Result[string] | null | undefined,
) {
  const leftText = String(left ?? "").trim();
  const rightText = String(right ?? "").trim();

  if (/date|time/i.test(column)) {
    const leftDate = Date.parse(leftText);
    const rightDate = Date.parse(rightText);
    if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
      return leftDate - rightDate;
    }
  }

  const leftNumber = getNumericValue(left);
  const rightNumber = getNumericValue(right);
  if (leftNumber !== null && rightNumber !== null) {
    return leftNumber - rightNumber;
  }

  return leftText.localeCompare(rightText, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function filterAndSortResults(
  results: Result[],
  columns: string[],
  searchTerm: string,
  columnFilters: ColumnFilters,
  sort: { column: string; direction: SortDirection } | null,
) {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const activeFilters = Object.entries(columnFilters).filter(([, value]) =>
    value.trim(),
  );

  const filteredResults = results.filter((row) => {
    if (
      normalizedSearch &&
      !columns.some((column) =>
        String(row[column] ?? "")
          .toLocaleLowerCase()
          .includes(normalizedSearch),
      )
    ) {
      return false;
    }

    return activeFilters.every(([column, value]) =>
      String(row[column] ?? "")
        .toLocaleLowerCase()
        .includes(value.trim().toLocaleLowerCase()),
    );
  });

  if (!sort) {
    return filteredResults;
  }

  return filteredResults.sort((left, right) => {
    const leftValue = left[sort.column];
    const rightValue = right[sort.column];
    const leftIsEmpty =
      leftValue == null || String(leftValue).trim().length === 0;
    const rightIsEmpty =
      rightValue == null || String(rightValue).trim().length === 0;
    if (leftIsEmpty !== rightIsEmpty) {
      return leftIsEmpty ? 1 : -1;
    }

    const comparison = compareValues(
      sort.column,
      leftValue,
      rightValue,
    );
    return sort.direction === "asc" ? comparison : -comparison;
  });
}
