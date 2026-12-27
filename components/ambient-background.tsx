"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { GradientASCII } from "./gradient-ascii";

const LIGHT_PALETTE = ["#efe6d6", "#d8bfa4", "#c16c45", "#9e3b1b"];
const DARK_PALETTE = ["#1a1613", "#2b2019", "#6f3c28", "#d87853"];
const SQL_CHARACTERS = " .,;_:=<>()|/*#";

export function AmbientBackground({ dimmed = false }: { dimmed?: boolean }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  const isLight = resolvedTheme !== "dark";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ${
        dimmed ? "opacity-20" : "opacity-100"
      }`}
      style={{
        maskImage: isLight
          ? "linear-gradient(to bottom, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.42) 40%, rgba(0,0,0,0.95) 100%)"
          : "linear-gradient(to bottom, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.35) 38%, rgba(0,0,0,0.9) 100%)",
        WebkitMaskImage: isLight
          ? "linear-gradient(to bottom, rgba(0,0,0,0.06) 0%, rgba(0,0,0,0.42) 40%, rgba(0,0,0,0.95) 100%)"
          : "linear-gradient(to bottom, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.35) 38%, rgba(0,0,0,0.9) 100%)",
      }}
    >
      <GradientASCII
        colors={isLight ? LIGHT_PALETTE : DARK_PALETTE}
        shape="horizon"
        characters={SQL_CHARACTERS}
        cellSize={20}
        density={isLight ? 0.62 : 0.58}
        glyphOpacity={isLight ? 0.42 : 0.34}
        glow={isLight ? 0 : 0.08}
        depthOfField={0}
        flicker={0.08}
        softness={isLight ? 0.65 : 0.75}
        scale={1.08}
        flow={0.28}
        speed={0.32}
        gradientOpacity={isLight ? 0.28 : 0.32}
        grain={isLight ? 0.03 : 0.045}
        variation={0}
        mouseInteraction
        scrambleRadius={0.08}
        clickEffect="wave"
        intro
        lightMode={isLight}
      />
    </div>
  );
}
