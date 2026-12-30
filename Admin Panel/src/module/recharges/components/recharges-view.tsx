"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, CheckCircle2, Clock, AlertTriangle, RefreshCw } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface RechargeOrderRow {
  id: number;
  uuid: string;
  user_id: number;
  user_nickname: string;
  user_phone: string;
  base_amount: string;
  tax_amount: string;
  total_amount: string;
  status: string;
  pg_provider: string;
  pg_txn_id: string | null;
  created_at: string;
}

interface RechargesResponse {
  orders: RechargeOrderRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalOrders: number;
    successCount: number;
    pendingCount: number;
    failedCount: number;
    totalGrossBase: string;
    totalTaxCollected: string;
    totalPayable: string;
  };
}

export function RechargesView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(20);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<RechargesResponse>({
    queryKey: [
      "admin",
      "recharges",
      search,
      status,
      fromDate,
      toDate,
      limit,
      offset,
    ],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: RechargesResponse;
      }>("/admin/recharges", {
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

  const reconcileMutation = useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string }) => {
      await apiClient.post(`/admin/recharges/${id}/reconcile`, { note });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "recharges"] });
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
  const orders = data?.orders ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          PayU Recharges Ledger
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Audit gateway transactions, tax splits, and manually reconcile dropped
          callbacks.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Gross Base Recharged",
            value: `₹${parseFloat(stats?.totalGrossBase || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: `Total payable: ₹${parseFloat(stats?.totalPayable || "0").toFixed(2)}`,
            tone: "emerald",
            icon: <CreditCard className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Successful Orders",
            value: stats?.successCount ?? 0,
            sublabel: `Tax collected: ₹${parseFloat(stats?.totalTaxCollected || "0").toFixed(2)}`,
            tone: "primary",
            icon: <CheckCircle2 className="h-4 w-4 text-primary" />,
          },
          {
            label: "Pending Orders",
            value: stats?.pendingCount ?? 0,
            sublabel: "Awaiting PayU webhook or reconcile",
            tone: (stats?.pendingCount ?? 0) > 0 ? "amber" : "default",
            icon: <Clock className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Failed / Cancelled",
            value: stats?.failedCount ?? 0,
            sublabel: `Out of ${stats?.totalOrders ?? 0} matching orders`,
            tone: (stats?.failedCount ?? 0) > 0 ? "rose" : "default",
            icon: <AlertTriangle className="h-4 w-4 text-rose-500" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search order UUID, PayU Txn ID, phone, or user..."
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
              { value: "success", label: "Success" },
              { value: "pending", label: "Pending" },
              { value: "failed", label: "Failed" },
              { value: "user_cancelled", label: "Cancelled" },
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
                <th className="px-4 py-3">Order / Txn</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3 text-right">Base (₹)</th>
                <th className="px-4 py-3 text-right">Tax (₹)</th>
                <th className="px-4 py-3 text-right">Total (₹)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading recharges...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-rose-500">
                    Failed to load recharge orders.
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No recharge orders match your filters.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono">
                      <div className="text-foreground">#{o.id}</div>
                      <div className="text-[10px] text-muted-foreground truncate max-w-[160px]">
                        {o.pg_txn_id || o.uuid}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {o.user_nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {o.user_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      ₹{parseFloat(o.base_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      ₹{parseFloat(o.tax_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-foreground">
                      ₹{parseFloat(o.total_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          o.status === "success"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : o.status === "pending"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(o.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {o.status !== "success" ? (
                        <button
                          type="button"
                          onClick={() => {
                            const note = window.prompt(
                              "Enter PayU verification / reconciliation note:",
                              "Verified in PayU dashboard",
                            );
                            if (note && note.trim()) {
                              reconcileMutation.mutate({
                                id: o.id,
                                note: note.trim(),
                              });
                            }
                          }}
                          className="h-7 px-2.5 rounded-md border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 text-[11px] font-medium inline-flex items-center gap-1"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Reconcile
                        </button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">—</span>
                      )}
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
