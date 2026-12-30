"use client";

import type { ReactNode } from "react";

export type StatTone =
  | "default"
  | "primary"
  | "emerald"
  | "amber"
  | "rose"
  | "sky";

export interface StatCardItem {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: StatTone;
  icon?: ReactNode;
}

const TONE_CLASS: Record<StatTone, string> = {
  default: "text-foreground",
  primary: "text-primary",
  emerald: "text-emerald-500",
  amber: "text-amber-500",
  rose: "text-rose-500",
  sky: "text-sky-500",
};

interface StatsGridProps {
  items: StatCardItem[];
  isLoading?: boolean;
  columns?: 3 | 4 | 5;
}

export function StatsGrid({
  items,
  isLoading = false,
  columns = 4,
}: StatsGridProps) {
  const gridCols =
    columns === 3
      ? "sm:grid-cols-2 lg:grid-cols-3"
      : columns === 5
        ? "sm:grid-cols-2 lg:grid-cols-5"
        : "sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className={`grid grid-cols-1 ${gridCols} gap-3`}>
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {item.label}
            </span>
            {item.icon ? (
              <span className="text-muted-foreground/80">{item.icon}</span>
            ) : null}
          </div>
          <div
            className={`text-2xl font-bold font-mono mt-2 ${
              TONE_CLASS[item.tone ?? "default"]
            }`}
          >
            {isLoading ? "—" : item.value}
          </div>
          {item.sublabel ? (
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              {item.sublabel}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
