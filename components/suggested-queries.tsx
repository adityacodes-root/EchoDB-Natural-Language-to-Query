"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { DATASETS, type DatasetId } from "@/lib/datasets";

export const SuggestedQueries = ({
  handleSuggestionClick,
  datasetId,
}: {
  handleSuggestionClick: (suggestion: string) => void;
  datasetId: DatasetId;
}) => {
  const [activeCategory, setActiveCategory] = useState("Selected");
  const dataset = DATASETS[datasetId];
  useEffect(() => {
    setActiveCategory("Selected");
  }, [datasetId]);
  const categories = [
    "Selected",
    ...Array.from(new Set(dataset.suggestions.map(({ category }) => category))),
  ];
  const queries =
    activeCategory === "Selected"
      ? dataset.suggestions.slice(0, 4)
      : dataset.suggestions.filter(
          ({ category }) => category === activeCategory,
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
            Explore this dataset
          </h2>
        </div>
        <div
          className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sm:justify-end sm:gap-x-4 sm:text-xs"
          role="group"
          aria-label="Filter example queries"
        >
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={activeCategory === category}
              onClick={() => setActiveCategory(category)}
              className={`button-feedback shrink-0 whitespace-nowrap border-b pb-1.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:pb-2 sm:text-xs ${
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
            className="button-feedback group flex min-h-[76px] items-start gap-3 border-b border-border/80 py-4 text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
