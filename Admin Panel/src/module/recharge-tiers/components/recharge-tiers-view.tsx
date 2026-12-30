"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Percent, Star, CheckCircle2, Layers, Plus, Trash2, Pencil } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";

interface RechargeTier {
  id: number;
  title: string | null;
  minAmount: number;
  bonusPercent: number;
  badgeText: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
}

interface RechargeTiersResponse {
  tiers: RechargeTier[];
  total: number;
  stats: {
    totalTiers: number;
    activeTiers: number;
    inactiveTiers: number;
    featuredTiers: number;
    maxBonusPercent: number;
    lowestThreshold: number;
  };
}

export function RechargeTiersView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [featured, setFeatured] = useState("all");

  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [minAmount, setMinAmount] = useState("500");
  const [bonusPercent, setBonusPercent] = useState("2");
  const [badgeText, setBadgeText] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState("0");

  const { data, isLoading, isError } = useQuery<RechargeTiersResponse>({
    queryKey: ["admin", "recharge-tiers", search, status, featured],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: RechargeTiersResponse;
      }>("/admin/recharge-tiers", {
        params: {
          search: search || undefined,
          status: status !== "all" ? status : undefined,
          featured: featured !== "all" ? featured : undefined,
        },
      });
      return res.data.data;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim() || null,
        minAmount: parseFloat(minAmount),
        bonusPercent: parseFloat(bonusPercent),
        badgeText: badgeText.trim() || null,
        isFeatured,
        isActive,
        sortOrder: parseInt(sortOrder, 10) || 0,
      };
      if (editingId) {
        await apiClient.patch(`/admin/recharge-tiers/${editingId}`, payload);
      } else {
        await apiClient.post("/admin/recharge-tiers", payload);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "recharge-tiers"] });
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/recharge-tiers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "recharge-tiers"] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, nextActive }: { id: number; nextActive: boolean }) => {
      await apiClient.patch(`/admin/recharge-tiers/${id}`, { isActive: nextActive });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "recharge-tiers"] });
    },
  });

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setMinAmount("500");
    setBonusPercent("2");
    setBadgeText("");
    setIsFeatured(false);
    setIsActive(true);
    setSortOrder("0");
  };

  const startEdit = (t: RechargeTier) => {
    setEditingId(t.id);
    setTitle(t.title ?? "");
    setMinAmount(String(t.minAmount));
    setBonusPercent(String(t.bonusPercent));
    setBadgeText(t.badgeText ?? "");
    setIsFeatured(t.isFeatured);
    setIsActive(t.isActive);
    setSortOrder(String(t.sortOrder));
  };

  const handleResetFilters = useCallback(() => {
    setSearch("");
    setStatus("all");
    setFeatured("all");
  }, []);

  const stats = data?.stats;
  const tiers = data?.tiers ?? [];

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Recharge Amount Threshold Master
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Configure automatic cashback percentages when users recharge above
          threshold amounts (e.g., ₹500 → +2% bonus).
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Total Tiers",
            value: stats?.totalTiers ?? 0,
            sublabel: `${stats?.activeTiers ?? 0} active · ${stats?.inactiveTiers ?? 0} inactive`,
            icon: <Layers className="h-4 w-4" />,
          },
          {
            label: "Max Cashback %",
            value: `${stats?.maxBonusPercent ?? 0}%`,
            sublabel: "Highest active bonus tier",
            tone: "emerald",
            icon: <Percent className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Featured Sale Packs",
            value: stats?.featuredTiers ?? 0,
            sublabel: "Highlighted with Sale banner in App",
            tone: "amber",
            icon: <Star className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Lowest Threshold",
            value: `₹${stats?.lowestThreshold ?? 0}`,
            sublabel: "Entry pack threshold",
            tone: "primary",
            icon: <CheckCircle2 className="h-4 w-4 text-primary" />,
          },
        ]}
      />

      {/* Create / Edit Tier Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="rounded-xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Title
          </label>
          <input
            type="text"
            placeholder="e.g. Value Pack"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Min Amount (₹)
          </label>
          <input
            type="number"
            required
            min={1}
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Bonus (%)
          </label>
          <input
            type="number"
            required
            min={0}
            step="0.01"
            value={bonusPercent}
            onChange={(e) => setBonusPercent(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Badge Text
          </label>
          <input
            type="text"
            placeholder="% Sale / Value Pack"
            value={badgeText}
            onChange={(e) => setBadgeText(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
          />
        </div>
        <div className="flex items-center gap-3 h-9">
          <label className="inline-flex items-center gap-1.5 text-xs text-foreground">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
            />
            Featured
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-foreground">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="flex-1 h-9 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            {editingId ? "Update" : "Add Tier"}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="h-9 px-2.5 rounded-lg border border-border text-xs text-muted-foreground"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      <TableFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by title, badge text, or exact amount..."
        showDateRange={false}
        selects={[
          {
            label: "Status",
            value: status,
            onChange: setStatus,
            options: [
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ],
          },
          {
            label: "Type",
            value: featured,
            onChange: setFeatured,
            options: [
              { value: "all", label: "All Packs" },
              { value: "featured", label: "Featured Sale" },
              { value: "standard", label: "Standard" },
            ],
          },
        ]}
        onReset={handleResetFilters}
      />

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-3">Threshold (₹)</th>
                <th className="px-4 py-3">Bonus %</th>
                <th className="px-4 py-3">Extra Credit</th>
                <th className="px-4 py-3">Title / Badge</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading tiers...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-rose-500">
                    Failed to load recharge bonus tiers.
                  </td>
                </tr>
              ) : tiers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No recharge tiers match your filters.
                  </td>
                </tr>
              ) : (
                tiers.map((t) => {
                  const extra = ((t.minAmount * t.bonusPercent) / 100).toFixed(2);
                  return (
                    <tr key={t.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono font-semibold text-foreground">
                        ₹{t.minAmount.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-emerald-500">
                        +{t.bonusPercent}%
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        +₹{extra}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-foreground">
                          {t.title || "—"}
                        </span>
                        {t.badgeText ? (
                          <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/15 text-primary">
                            {t.badgeText}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            toggleMutation.mutate({
                              id: t.id,
                              nextActive: !t.isActive,
                            })
                          }
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            t.isActive
                              ? "bg-emerald-500/15 text-emerald-500"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {t.isActive ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(t)}
                            className="h-7 px-2 rounded-md border border-border hover:bg-muted text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete ₹${t.minAmount} tier?`)) {
                                deleteMutation.mutate(t.id);
                              }
                            }}
                            className="h-7 px-2 rounded-md border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
