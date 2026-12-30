"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Gift, CheckCircle2, Users, Coins } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface PromotionRow {
  id: number;
  code: string;
  name: string;
  type: string;
  amount: string;
  target_gender: string;
  is_active: number;
  starts_at: string;
  ends_at: string;
  claim_count: number;
  total_disbursed: string;
}

interface PromotionsResponse {
  promotions: PromotionRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalPromotions: number;
    activePromotions: number;
    totalClaims: number;
    totalDisbursed: string;
  };
}

export function PromotionsView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [targetGender, setTargetGender] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<PromotionsResponse>({
    queryKey: [
      "admin",
      "promotions",
      search,
      status,
      targetGender,
      fromDate,
      toDate,
      limit,
      offset,
    ],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: PromotionsResponse;
      }>("/admin/promotions", {
        params: {
          search: search || undefined,
          status: status !== "all" ? status : undefined,
          targetGender: targetGender !== "all" ? targetGender : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit,
          offset,
        },
      });
      return res.data.data;
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      await apiClient.patch(`/admin/promotions/${id}/status`, { isActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "promotions"] });
    },
  });

  const handleReset = useCallback(() => {
    setSearch("");
    setStatus("all");
    setTargetGender("all");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const rows = data?.promotions ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Promotions &amp; Bonuses
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Manage wallet promotional campaigns and monitor total bonus float
          disbursed.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Total Campaigns",
            value: stats?.totalPromotions ?? 0,
            sublabel: "Configured wallet promotions",
            icon: <Gift className="h-4 w-4" />,
          },
          {
            label: "Active Campaigns",
            value: stats?.activePromotions ?? 0,
            sublabel: "Currently granting bonuses",
            tone: "emerald",
            icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Total Claims",
            value: (stats?.totalClaims ?? 0).toLocaleString("en-IN"),
            sublabel: "Unique user redemptions",
            tone: "sky",
            icon: <Users className="h-4 w-4 text-sky-500" />,
          },
          {
            label: "Total Disbursed",
            value: `₹${parseFloat(stats?.totalDisbursed || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel: "Promotional wallet credit issued",
            tone: "primary",
            icon: <Coins className="h-4 w-4 text-primary" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search campaign code, name, or type..."
        selects={[
          {
            label: "Status",
            value: status,
            onChange: (val) => {
              setStatus(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ],
          },
          {
            label: "Target",
            value: targetGender,
            onChange: (val) => {
              setTargetGender(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All Genders" },
              { value: "male", label: "Male" },
              { value: "female", label: "Female" },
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
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3 text-right">Bonus (₹)</th>
                <th className="px-4 py-3 text-right">Claims</th>
                <th className="px-4 py-3 text-right">Disbursed (₹)</th>
                <th className="px-4 py-3">Window</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Loading promotions...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-rose-500">
                    Failed to load promotions.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No promotions match your filters.
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{p.name}</div>
                      <div className="text-[11px] font-mono text-primary">
                        {p.code} · {p.type}
                      </div>
                    </td>
                    <td className="px-4 py-3 capitalize">{p.target_gender}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      ₹{parseFloat(p.amount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {p.claim_count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-500">
                      ₹{parseFloat(p.total_disbursed).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground">
                      {new Date(p.starts_at).toLocaleDateString("en-IN")} →{" "}
                      {new Date(p.ends_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          toggleMutation.mutate({
                            id: p.id,
                            isActive: !Boolean(p.is_active),
                          })
                        }
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                          p.is_active
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {p.is_active ? "Active" : "Paused"}
                      </button>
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
