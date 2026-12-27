"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export const Header = ({ handleClear }: { handleClear: () => void }) => {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <header className="flex items-center justify-between gap-4 border-b border-border py-5">
      <button
        type="button"
        onClick={handleClear}
        className="group flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="EchoDB home"
      >
        <svg
          viewBox="0 0 256 256"
          className="h-7 w-7 shrink-0 text-primary"
          aria-hidden="true"
        >
          <g fill="currentColor">
            <rect x="28" y="64" width="76" height="24" rx="12" />
            <rect x="28" y="116" width="96" height="24" rx="12" />
            <rect x="28" y="168" width="64" height="24" rx="12" />
            <path d="M148 64h16l64 64-64 64h-16l64-64z" />
          </g>
        </svg>
        <span className="font-serif text-xl leading-none tracking-tight">
          Echo<span className="text-primary">DB</span>
        </span>
        <span className="mt-1 hidden border-l border-border pl-3 text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground sm:inline">
          Natural language → SQL
        </span>
      </button>
      {mounted && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          className="shrink-0 rounded-none text-muted-foreground"
        >
          {theme === "dark" ? (
            <Moon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      )}
    </header>
  );
};
