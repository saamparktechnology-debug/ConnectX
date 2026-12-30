"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationBarProps {
  total: number;
  limit: number;
  offset: number;
  onPageChange: (nextOffset: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}

export function PaginationBar({
  total,
  limit,
  offset,
  onPageChange,
  onLimitChange,
}: PaginationBarProps) {
  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(total, offset + limit);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs text-muted-foreground">
      <div>
        Showing <span className="font-mono font-semibold text-foreground">{start}</span>–
        <span className="font-mono font-semibold text-foreground">{end}</span> of{" "}
        <span className="font-mono font-semibold text-foreground">{total}</span>
      </div>

      <div className="flex items-center gap-2">
        {onLimitChange ? (
          <select
            value={limit}
            onChange={(e) => onLimitChange(parseInt(e.target.value, 10))}
            className="h-8 px-2 rounded-md border border-border bg-background text-xs text-foreground"
          >
            {[10, 20, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
        ) : null}

        <button
          type="button"
          disabled={offset <= 0}
          onClick={() => onPageChange(Math.max(0, offset - limit))}
          className="h-8 px-2.5 rounded-md border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        <span className="font-mono text-foreground px-1">
          {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          disabled={offset + limit >= total}
          onClick={() => onPageChange(offset + limit)}
          className="h-8 px-2.5 rounded-md border border-border bg-background hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 text-foreground"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
