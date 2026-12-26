"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";

const queryGroups = [
  {
    category: "Geography",
    queries: [
      "Which countries have the most unicorn companies?",
      "Compare total valuation across India, China, and the United States.",
      "Which cities have the most unicorns in the United States?",
    ],
  },
  {
    category: "Valuation",
    queries: [
      "Show the 10 highest-valued unicorns.",
      "What is the average valuation by country?",
      "Which industries have the highest total valuation?",
    ],
  },
  {
    category: "Industries",
    queries: [
      "How many unicorns are in each industry?",
      "Which industries have the highest average valuation?",
      "Compare healthcare companies across the top five countries.",
    ],
  },
  {
    category: "Investors",
    queries: [
      "Which investors appear most often across unicorns?",
      "Show the unicorns backed by Sequoia Capital.",
      "Which companies have the most listed investors?",
    ],
  },
  {
    category: "By year",
    queries: [
      "How many unicorns joined each year?",
      "Which countries added the most unicorns in 2021?",
      "Show unicorn valuations by year joined.",
    ],
  },
];

const featuredQueries = [
  { category: "Geography", query: queryGroups[0].queries[0] },
  { category: "Valuation", query: queryGroups[1].queries[0] },
  { category: "Industries", query: queryGroups[2].queries[0] },
  { category: "By year", query: queryGroups[4].queries[0] },
];

const categories = [
  "Selected",
  ...queryGroups.map(({ category }) => category),
];

export const SuggestedQueries = ({
  handleSuggestionClick,
}: {
  handleSuggestionClick: (suggestion: string) => void;
}) => {
  const [activeCategory, setActiveCategory] = useState("Selected");
  const queries =
    activeCategory === "Selected"
      ? featuredQueries
      : queryGroups
          .filter(({ category }) => category === activeCategory)
          .flatMap(({ category, queries }) =>
            queries.map((query) => ({ category, query })),
          );

  return (
    <section className="mt-12" aria-labelledby="suggestions-heading">
      <div className="flex flex-col gap-4 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-primary">
            Try a query
          </p>
          <h2
            id="suggestions-heading"
            className="mt-1 font-serif text-2xl tracking-tight"
          >
            Start with a question
          </h2>
        </div>
        <div
          className="grid grid-cols-3 gap-x-2 gap-y-1 text-[11px] sm:flex sm:flex-wrap sm:gap-x-4 sm:justify-end sm:text-xs"
          role="group"
          aria-label="Filter example queries"
        >
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={activeCategory === category}
              onClick={() => setActiveCategory(category)}
              className={`shrink-0 border-b pb-2 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs ${
                activeCategory === category
                  ? "border-primary font-semibold text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-x-10 sm:grid-cols-2">
        {queries.map(({ category, query }, index) => (
          <button
            key={`${category}-${query}`}
            type="button"
            onClick={() => handleSuggestionClick(query)}
            className="group flex min-h-[76px] items-start gap-3 border-b border-border/80 py-4 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="pt-0.5 font-mono text-[10px] text-muted-foreground">
              0{index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                {category}
              </span>
              <span className="text-sm leading-5">{query}</span>
            </span>
            <ArrowUpRight
              className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>

      <p className="mt-4 max-w-xl text-xs leading-5 text-muted-foreground">
        Every answer includes the SQL used to retrieve it.
      </p>
    </section>
  );
};
