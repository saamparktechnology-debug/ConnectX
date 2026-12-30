"use client";

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { PhoneCall, Clock, TrendingUp, Activity } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface AdminCallRow {
  id: number;
  uuid: string;
  caller_nickname: string;
  caller_phone: string;
  receiver_nickname: string;
  receiver_phone: string;
  start_time: string;
  end_time: string;
  duration_seconds: number;
  billed_minutes: number;
  amount_deducted: string;
  amount_earned: string;
  platform_margin: string;
  status: string;
}

interface CallsResponse {
  calls: AdminCallRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalCalls: number;
    activeLiveCalls: number;
    totalBilledMinutes: number;
    totalCallerDeducted: string;
    totalCompanionEarned: string;
    totalPlatformMargin: string;
  };
}

function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function CallsView() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<CallsResponse>({
    queryKey: ["admin", "calls", search, status, fromDate, toDate, limit, offset],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: CallsResponse;
      }>("/admin/calls", {
        params: {
          search: search || undefined,
          status: status !== "all" ? status : undefined,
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
    setStatus("all");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const calls = data?.calls ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Call Sessions &amp; Billing
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Inspect finalized voice calls, billed minutes, companion payouts,
            and platform margin.
          </p>
        </div>
        <span className="px-3 py-1 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-500 text-xs font-mono font-semibold">
          {stats?.activeLiveCalls ?? 0} Live Calls
        </span>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Matching Calls",
            value: (stats?.totalCalls ?? 0).toLocaleString("en-IN"),
            sublabel: `${stats?.activeLiveCalls ?? 0} live sessions right now`,
            icon: <PhoneCall className="h-4 w-4" />,
          },
          {
            label: "Billed Minutes",
            value: `${(stats?.totalBilledMinutes ?? 0).toLocaleString("en-IN")} min`,
            sublabel: "Across filtered calls",
            tone: "sky",
            icon: <Clock className="h-4 w-4 text-sky-500" />,
          },
          {
            label: "Caller Billed / Earned",
            value: `₹${parseFloat(stats?.totalCallerDeducted || "0").toFixed(2)}`,
            sublabel: `Companions earned ₹${parseFloat(stats?.totalCompanionEarned || "0").toFixed(2)}`,
            tone: "emerald",
            icon: <Activity className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Platform Margin",
            value: `₹${parseFloat(stats?.totalPlatformMargin || "0").toFixed(2)}`,
            sublabel: "Net retained revenue",
            tone: "primary",
            icon: <TrendingUp className="h-4 w-4 text-primary" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search caller, companion, phone, or call UUID..."
        selects={[
          {
            label: "Status",
            value: status,
            onChange: (val) => {
              setStatus(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All Statuses" },
              { value: "finalized", label: "Finalized" },
              { value: "refunded", label: "Refunded" },
              { value: "disputed", label: "Disputed" },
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
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3 text-right">Billed (₹)</th>
                <th className="px-4 py-3 text-right">Earned (₹)</th>
                <th className="px-4 py-3 text-right">Margin (₹)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading calls...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-rose-500">
                    Failed to load call sessions.
                  </td>
                </tr>
              ) : calls.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No calls match the current filters.
                  </td>
                </tr>
              ) : (
                calls.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {c.caller_nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {c.caller_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {c.receiver_nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {c.receiver_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <div>{fmtDuration(c.duration_seconds)}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {c.billed_minutes} billed min
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      ₹{parseFloat(c.amount_deducted).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-500">
                      ₹{parseFloat(c.amount_earned).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-primary">
                      ₹{parseFloat(c.platform_margin).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500 capitalize">
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(c.start_time).toLocaleString("en-IN")}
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
