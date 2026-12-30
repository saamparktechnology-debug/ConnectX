"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Search, RotateCcw, Calendar } from "lucide-react";

export interface FilterOption {
  label: string;
  value: string;
}

export interface SelectFilterConfig {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
}

interface TableFilterBarProps {
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  selects?: SelectFilterConfig[];
  fromDate?: string;
  toDate?: string;
  onFromDateChange?: (value: string) => void;
  onToDateChange?: (value: string) => void;
  showDateRange?: boolean;
  onReset?: () => void;
  rightSlot?: ReactNode;
}

export function TableFilterBar({
  search = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  selects = [],
  fromDate = "",
  toDate = "",
  onFromDateChange,
  onToDateChange,
  showDateRange = true,
  onReset,
  rightSlot,
}: TableFilterBarProps) {
  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  useEffect(() => {
    if (!onSearchChange) return;
    const timer = setTimeout(() => {
      if (localSearch !== search) {
        onSearchChange(localSearch);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, search, onSearchChange]);

  const hasActiveFilters =
    Boolean(localSearch) ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    selects.some((s) => s.value !== "all" && s.value !== "");

  return (
    <div className="rounded-xl border border-border bg-card p-3 flex flex-wrap items-center gap-2.5">
      {onSearchChange ? (
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      ) : null}

      {selects.map((sel) => (
        <div key={sel.label} className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground hidden sm:inline">
            {sel.label}:
          </span>
          <select
            value={sel.value}
            onChange={(e) => sel.onChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {sel.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      ))}

      {showDateRange && onFromDateChange && onToDateChange ? (
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-muted-foreground hidden sm:inline" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            title="From date"
            className="h-9 px-2 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <span className="text-xs text-muted-foreground">–</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            title="To date"
            className="h-9 px-2 rounded-lg border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      ) : null}

      {onReset && hasActiveFilters ? (
        <button
          type="button"
          onClick={() => {
            setLocalSearch("");
            onReset();
          }}
          className="h-9 px-2.5 rounded-lg border border-border bg-background hover:bg-muted text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      ) : null}

      {rightSlot ? <div className="ml-auto flex items-center gap-2">{rightSlot}</div> : null}
    </div>
  );
}
