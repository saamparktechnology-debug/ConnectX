"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ArrowUpRight, ArrowDownLeft, Scale, Plus } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface LedgerRow {
  id: number;
  uuid: string;
  user_id: number;
  user_nickname: string;
  user_phone: string;
  type: string;
  direction: "credit" | "debit";
  amount: string;
  balance_before: string;
  balance_after: string;
  reference_type: string;
  reference_id: number;
  created_at: string;
}

interface LedgerResponse {
  transactions: LedgerRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalEntries: number;
    creditCount: number;
    debitCount: number;
    totalCredits: string;
    totalDebits: string;
    netFlow: string;
  };
}

export function LedgerView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [direction, setDirection] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const [showAdjust, setShowAdjust] = useState(false);
  const [adjUserId, setAdjUserId] = useState("");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjDirection, setAdjDirection] = useState<"credit" | "debit">("credit");
  const [adjReason, setAdjReason] = useState("");

  const { data, isLoading, isError } = useQuery<LedgerResponse>({
    queryKey: [
      "admin",
      "ledger",
      search,
      type,
      direction,
      fromDate,
      toDate,
      limit,
      offset,
    ],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: LedgerResponse;
      }>("/admin/ledger", {
        params: {
          search: search || undefined,
          type: type !== "all" ? type : undefined,
          direction: direction !== "all" ? direction : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit,
          offset,
        },
      });
      return res.data.data;
    },
  });

  const adjustMutation = useMutation({
    mutationFn: async () => {
      await apiClient.post("/admin/ledger/adjust", {
        userId: parseInt(adjUserId, 10),
        amount: parseFloat(adjAmount),
        direction: adjDirection,
        reason: adjReason.trim(),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "ledger"] });
      setShowAdjust(false);
      setAdjUserId("");
      setAdjAmount("");
      setAdjReason("");
    },
  });

  const handleReset = useCallback(() => {
    setSearch("");
    setType("all");
    setDirection("all");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const rows = data?.transactions ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Financial Ledger
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Double-entry wallet journal covering recharges, call billing,
            bonuses, payouts, and admin adjustments.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdjust((v) => !v)}
          className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Manual Adjustment
        </button>
      </div>

      {showAdjust ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            adjustMutation.mutate();
          }}
          className="rounded-xl border border-primary/30 bg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              User ID
            </label>
            <input
              type="number"
              required
              value={adjUserId}
              onChange={(e) => setAdjUserId(e.target.value)}
              placeholder="Numeric User ID"
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Direction
            </label>
            <select
              value={adjDirection}
              onChange={(e) =>
                setAdjDirection(e.target.value as "credit" | "debit")
              }
              className="w-full h-9 px-2.5 rounded-lg border border-border bg-background text-xs"
            >
              <option value="credit">Credit (+)</option>
              <option value="debit">Debit (-)</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Amount (₹)
            </label>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Audit Reason
            </label>
            <input
              type="text"
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="Reason for adjustment"
              className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={adjustMutation.isPending}
            className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
          >
            {adjustMutation.isPending ? "Applying..." : "Apply Adjustment"}
          </button>
        </form>
      ) : null}

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Total Entries",
            value: (stats?.totalEntries ?? 0).toLocaleString("en-IN"),
            sublabel: `${stats?.creditCount ?? 0} credits · ${stats?.debitCount ?? 0} debits`,
            icon: <BookOpen className="h-4 w-4" />,
          },
          {
            label: "Total Credits",
            value: `₹${parseFloat(stats?.totalCredits || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: "Inflows matching filter",
            tone: "emerald",
            icon: <ArrowDownLeft className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Total Debits",
            value: `₹${parseFloat(stats?.totalDebits || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: "Outflows matching filter",
            tone: "rose",
            icon: <ArrowUpRight className="h-4 w-4 text-rose-500" />,
          },
          {
            label: "Net Ledger Flow",
            value: `₹${parseFloat(stats?.netFlow || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: "Credits minus debits",
            tone: "primary",
            icon: <Scale className="h-4 w-4 text-primary" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search txn UUID, phone, nickname, or CX ID..."
        selects={[
          {
            label: "Type",
            value: type,
            onChange: (val) => {
              setType(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All Types" },
              { value: "recharge", label: "Recharge" },
              { value: "call_debit", label: "Call Debit" },
              { value: "call_credit", label: "Call Credit" },
              { value: "withdrawal", label: "Withdrawal" },
              { value: "withdrawal_refund", label: "Withdrawal Refund" },
              { value: "promotion", label: "Promotion / Bonus" },
              { value: "admin_adjustment", label: "Admin Adjustment" },
            ],
          },
          {
            label: "Direction",
            value: direction,
            onChange: (val) => {
              setDirection(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "Both" },
              { value: "credit", label: "Credit (+)" },
              { value: "debit", label: "Debit (-)" },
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
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Amount (₹)</th>
                <th className="px-4 py-3 text-right">Before → After</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading ledger...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-rose-500">
                    Failed to load financial ledger.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No ledger entries match your filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {r.user_nickname} (#{r.user_id})
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {r.user_phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-muted text-foreground">
                        {r.type}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold ${
                        r.direction === "credit"
                          ? "text-emerald-500"
                          : "text-rose-500"
                      }`}
                    >
                      {r.direction === "credit" ? "+" : "-"}₹
                      {parseFloat(r.amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      ₹{parseFloat(r.balance_before).toFixed(2)} → ₹
                      {parseFloat(r.balance_after).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">
                      {r.reference_type} #{r.reference_id}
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
