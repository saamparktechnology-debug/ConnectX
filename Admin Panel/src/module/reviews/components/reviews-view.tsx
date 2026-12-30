"use client";

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, Flag, AlertTriangle, MessageSquare } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface ReviewRow {
  id: number;
  call_id: number;
  rating: number;
  comment: string | null;
  flagged_reason: string | null;
  is_flagged: number;
  created_at: string;
  caller_name: string;
  caller_phone: string;
  companion_name: string;
  companion_phone: string;
}

interface ReviewsResponse {
  reviews: ReviewRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalFlagged: number;
    oneStarCount: number;
    twoStarCount: number;
    averageRating: string;
    totalReviews: number;
  };
}

export function ReviewsView() {
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState("all");
  const [flaggedOnly, setFlaggedOnly] = useState("flagged");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<ReviewsResponse>({
    queryKey: [
      "admin",
      "reviews",
      search,
      rating,
      flaggedOnly,
      fromDate,
      toDate,
      limit,
      offset,
    ],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: ReviewsResponse;
      }>("/admin/ratings/flagged", {
        params: {
          search: search || undefined,
          rating: rating !== "all" ? rating : undefined,
          flaggedOnly,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit,
          offset,
        },
      });
      return res.data.data;
    },
  });

  const handleReset = useCallback(() => {
    setSearch("");
    setRating("all");
    setFlaggedOnly("flagged");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const rows = data?.reviews ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Flagged Reviews &amp; Quality Moderation
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Monitor low-rated calls (1–2 stars) and flagged companion feedback.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Flagged Reviews",
            value: stats?.totalFlagged ?? 0,
            sublabel: "1–2 star or manually flagged",
            tone: (stats?.totalFlagged ?? 0) > 0 ? "rose" : "default",
            icon: <Flag className="h-4 w-4 text-rose-500" />,
          },
          {
            label: "1-Star Ratings",
            value: stats?.oneStarCount ?? 0,
            sublabel: "Severe quality escalations",
            tone: "rose",
            icon: <AlertTriangle className="h-4 w-4 text-rose-500" />,
          },
          {
            label: "2-Star Ratings",
            value: stats?.twoStarCount ?? 0,
            sublabel: "Below-average experiences",
            tone: "amber",
            icon: <Star className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Platform Avg Rating",
            value: `${stats?.averageRating ?? "0.00"} ★`,
            sublabel: `Across ${stats?.totalReviews ?? 0} total reviews`,
            tone: "emerald",
            icon: <MessageSquare className="h-4 w-4 text-emerald-500" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search caller, companion, comment, or phone..."
        selects={[
          {
            label: "Scope",
            value: flaggedOnly,
            onChange: (val) => {
              setFlaggedOnly(val);
              setOffset(0);
            },
            options: [
              { value: "flagged", label: "Flagged / Low (≤2★)" },
              { value: "all", label: "All Reviews" },
            ],
          },
          {
            label: "Rating",
            value: rating,
            onChange: (val) => {
              setRating(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All Stars" },
              { value: "1", label: "1 Star" },
              { value: "2", label: "2 Stars" },
              { value: "3", label: "3 Stars" },
              { value: "4", label: "4 Stars" },
              { value: "5", label: "5 Stars" },
            ],
          },
        ]}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={(val) => {
          setFromDate(val);
          setOffset(0);
        }}
        onToDateChange={(val) => {
          setToDate(val);
          setOffset(0);
        }}
        onReset={handleReset}
      />

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-3">Caller</th>
                <th className="px-4 py-3">Companion</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Review Comment</th>
                <th className="px-4 py-3">Flag Reason</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading reviews...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-rose-500">
                    Failed to load reviews.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No reviews match your filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {r.caller_name}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {r.caller_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {r.companion_name}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {r.companion_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-amber-500">
                      {"★".repeat(r.rating)} ({r.rating})
                    </td>
                    <td className="px-4 py-3 text-foreground max-w-xs">
                      {r.comment || "—"}
                    </td>
                    <td className="px-4 py-3 text-rose-400">
                      {r.flagged_reason || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 pb-3">
          <PaginationBar
            total={total}
            limit={limit}
            offset={offset}
            onPageChange={setOffset}
            onLimitChange={(next) => {
              setLimit(next);
              setOffset(0);
            }}
          />
        </div>
      </div>
    </div>
  );
}
