"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";
import { HelpDialog } from "./help-dialog";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export const Header = ({ handleClear }: { handleClear: () => void }) => {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === "dark";

  const handleToggleTheme = () => {
    const next = isDark ? "light" : "dark";
    const goingDark = next === "dark";
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    window.dispatchEvent(
      new CustomEvent("echodb:theme-wave", {
        detail: { direction: goingDark ? "down" : "up" },
      }),
    );

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
      };
    };

    if (!doc.startViewTransition || reduceMotion) {
      setTheme(next);
      return;
    }

    const transition = doc.startViewTransition(() => {
      document.documentElement.classList.toggle("dark", goingDark);
      setTheme(next);
    });

    const gradientDir = goingDark ? "to bottom" : "to top";
    const mask = `linear-gradient(${gradientDir}, #000 0%, #000 33%, rgba(0, 0, 0, 0.72) 44%, rgba(0, 0, 0, 0.28) 56%, transparent 67%, transparent 100%)`;
    const from = goingDark ? "0% 100%" : "0% 0%";
    const to = goingDark ? "0% 0%" : "0% 100%";

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            maskImage: [mask, mask],
            maskSize: ["100% 300%", "100% 300%"],
            maskRepeat: ["no-repeat", "no-repeat"],
            maskPosition: [from, to],
          } as PropertyIndexedKeyframes,
          {
            duration: 420,
            easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
            fill: "forwards",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
  };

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
      <div className="flex shrink-0 items-center gap-1">
        <HelpDialog />
        {mounted && (
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleTheme}
            aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
            title={`Switch to ${isDark ? "light" : "dark"} mode`}
            className="shrink-0 rounded-none text-muted-foreground"
          >
            {isDark ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
    </header>
  );
};
