import assert from "node:assert/strict";
import test from "node:test";

import { filterAndSortResults } from "@/lib/result-utils";
import type { Result } from "@/lib/types";

test("search and column filters match against all result rows", () => {
  const results: Result[] = [
    { company: "Alpha", country: "United States", valuation: "9.5" },
    { company: "Beta", country: "China", valuation: "120" },
    { company: "Gamma", country: "China", valuation: "40" },
  ];

  const filtered = filterAndSortResults(
    results,
    ["company", "country", "valuation"],
    "amm",
    { country: "china" },
    null,
  );

  assert.deepEqual(filtered, [
    { company: "Gamma", country: "China", valuation: "40" },
  ]);
});

test("sort compares numeric strings numerically and dates chronologically", () => {
  const results: Result[] = [
    { company: "Later", valuation: "9.5", date_joined: "2017-04-07" },
    { company: "Earlier", valuation: "120", date_joined: "2014-01-23" },
  ];

  const byValuation = filterAndSortResults(
    results,
    ["company", "valuation", "date_joined"],
    "",
    {},
    { column: "valuation", direction: "desc" },
  );
  const byDate = filterAndSortResults(
    results,
    ["company", "valuation", "date_joined"],
    "",
    {},
    { column: "date_joined", direction: "asc" },
  );

  assert.deepEqual(byValuation.map((row) => row.company), ["Earlier", "Later"]);
  assert.deepEqual(byDate.map((row) => row.company), ["Earlier", "Later"]);
});

test("sort keeps empty values last in either direction", () => {
  const results: Result[] = [
    { company: "Missing", valuation: "" },
    { company: "Valued", valuation: "10" },
  ];

  const sorted = filterAndSortResults(
    results,
    ["company", "valuation"],
    "",
    {},
    { column: "valuation", direction: "desc" },
  );

  assert.deepEqual(sorted.map((row) => row.company), ["Valued", "Missing"]);
});
