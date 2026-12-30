"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Banknote, Clock, CheckCircle2, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface WithdrawalRow {
  id: number;
  uuid: string;
  user_id: number;
  user_nickname: string;
  user_phone: string;
  user_public_id: string | null;
  requested_amount: string;
  tax_amount: string;
  net_amount: string;
  payout_upi_id: string;
  status: string;
  admin_note: string | null;
  created_at: string;
}

interface WithdrawalsResponse {
  withdrawals: WithdrawalRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    pendingCount: number;
    pendingAmount: string;
    paidCount: number;
    paidAmount: string;
    rejectedCount: number;
    totalRequests: number;
  };
}

export function WithdrawalsView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("pending");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<WithdrawalsResponse>({
    queryKey: [
      "admin",
      "withdrawals",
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
        data: WithdrawalsResponse;
      }>("/admin/withdrawals", {
        params: {
          search: search || undefined,
          status,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit,
          offset,
        },
      });
      return res.data.data;
    },
  });

  const settleMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      note,
    }: {
      id: number;
      action: "paid" | "rejected";
      note?: string;
    }) => {
      await apiClient.post(`/admin/withdrawals/${id}/settle`, { action, note });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "withdrawals"] });
    },
  });

  const handleReset = useCallback(() => {
    setSearch("");
    setStatus("pending");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const rows = data?.withdrawals ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          UPI Withdrawals Queue
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Settle companion UPI payout requests or reject with automatic wallet
          refund.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Pending Payouts",
            value: `₹${parseFloat(stats?.pendingAmount || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: `${stats?.pendingCount ?? 0} pending requests`,
            tone: "amber",
            icon: <Clock className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Total Paid Out",
            value: `₹${parseFloat(stats?.paidAmount || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: `${stats?.paidCount ?? 0} settled transfers`,
            tone: "emerald",
            icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Rejected & Refunded",
            value: stats?.rejectedCount ?? 0,
            sublabel: "Returned to companion wallet",
            tone: "rose",
            icon: <XCircle className="h-4 w-4 text-rose-500" />,
          },
          {
            label: "All-Time Requests",
            value: stats?.totalRequests ?? 0,
            sublabel: "Total UPI withdrawal submissions",
            icon: <Banknote className="h-4 w-4" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search UPI ID, companion nickname, phone, or UUID..."
        selects={[
          {
            label: "Status",
            value: status,
            onChange: (val) => {
              setStatus(val);
              setOffset(0);
            },
            options: [
              { value: "pending", label: "Pending" },
              { value: "all", label: "All Statuses" },
              { value: "paid", label: "Paid" },
              { value: "rejected", label: "Rejected" },
              { value: "failed", label: "Failed" },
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
                <th className="px-4 py-3">Companion</th>
                <th className="px-4 py-3">UPI ID</th>
                <th className="px-4 py-3 text-right">Requested (₹)</th>
                <th className="px-4 py-3 text-right">Tax 2.5%</th>
                <th className="px-4 py-3 text-right">Net Payout (₹)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Requested At</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading withdrawals...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-rose-500">
                    Failed to load withdrawals.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No withdrawal requests match your filters.
                  </td>
                </tr>
              ) : (
                rows.map((w) => (
                  <tr key={w.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {w.user_nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {w.user_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-primary font-semibold">
                      {w.payout_upi_id}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      ₹{parseFloat(w.requested_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      ₹{parseFloat(w.tax_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-500">
                      ₹{parseFloat(w.net_amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          w.status === "paid"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : w.status === "pending"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(w.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {w.status === "pending" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const utr = window.prompt(
                                "Enter UPI UTR / Reference note:",
                                "Paid via UPI",
                              );
                              if (utr !== null) {
                                settleMutation.mutate({
                                  id: w.id,
                                  action: "paid",
                                  note: utr.trim() || "Paid via UPI",
                                });
                              }
                            }}
                            className="h-7 px-2.5 rounded-md bg-emerald-600 text-white text-[11px] font-medium hover:opacity-90"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const reason = window.prompt(
                                "Rejection reason (amount will be refunded):",
                                "Invalid UPI ID",
                              );
                              if (reason !== null) {
                                settleMutation.mutate({
                                  id: w.id,
                                  action: "rejected",
                                  note: reason.trim() || "Rejected by admin",
                                });
                              }
                            }}
                            className="h-7 px-2.5 rounded-md border border-rose-500/30 text-rose-500 text-[11px] font-medium hover:bg-rose-500/10"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {w.admin_note || "Settled"}
                        </span>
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
