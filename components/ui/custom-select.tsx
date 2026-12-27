"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectOption = {
  value: string;
  label: string;
  meta?: string;
};

export type SelectGroup = {
  label?: string;
  options: SelectOption[];
};

type CustomSelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options?: SelectOption[];
  groups?: SelectGroup[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  menuClassName?: string;
  triggerClassName?: string;
  align?: "left" | "right";
};

export function CustomSelect({
  value,
  onValueChange,
  options,
  groups,
  placeholder = "Select…",
  disabled = false,
  ariaLabel,
  className,
  menuClassName,
  triggerClassName,
  align = "left",
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const normalizedGroups: SelectGroup[] = useMemo(() => {
    if (groups?.length) return groups.filter((g) => g.options.length > 0);
    if (options?.length) return [{ options }];
    return [];
  }, [groups, options]);

  const flatOptions = useMemo(
    () => normalizedGroups.flatMap((g) => g.options),
    [normalizedGroups],
  );

  const selected = flatOptions.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const currentIdx = flatOptions.findIndex((o) => o.value === value);
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + delta + flatOptions.length) % flatOptions.length;
      const next = flatOptions[nextIdx];
      if (next) onValueChange(next.value);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-2 rounded-none border border-input bg-background px-3 text-left text-sm font-normal normal-case tracking-normal text-foreground hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          open && "border-foreground/40",
          triggerClassName,
        )}
      >
        <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            "absolute top-full z-40 mt-1 max-h-72 min-w-full overflow-y-auto border border-border bg-popover py-1 shadow-sm",
            align === "right" ? "right-0" : "left-0",
            menuClassName,
          )}
        >
          {normalizedGroups.map((group, groupIdx) => (
            <div
              key={group.label ?? `group-${groupIdx}`}
              className={cn(groupIdx > 0 && "mt-1 border-t border-border pt-1")}
            >
              {group.label && (
                <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-medium text-muted-foreground">
                  {group.label}
                </p>
              )}
              {group.options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-left text-[13px] text-foreground hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
                      isSelected && "bg-accent/60 font-medium",
                    )}
                  >
                    <span className="min-w-0 truncate">{opt.label}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {opt.meta && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {opt.meta}
                        </span>
                      )}
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 text-foreground/70"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
