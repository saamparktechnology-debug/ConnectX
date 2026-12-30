"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  UserCheck,
  ShieldAlert,
  Wallet,
  Ban,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface AdminUserRow {
  id: number;
  uuid: string;
  public_id: string | null;
  phone: string;
  nickname: string;
  real_name: string | null;
  gender: "male" | "female";
  birth_year: number | null;
  primary_language: string | null;
  category_tag: string | null;
  avatar_url: string | null;
  onboarding_status: string;
  is_suspended: number;
  suspension_reason: string | null;
  is_online: boolean;
  wallet_balance_inr: string;
  created_at: string;
}

interface UsersResponse {
  users: AdminUserRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    total: number;
    active: number;
    online: number;
    suspended: number;
    approvedKyc: number;
    pendingKyc: number;
    totalWalletBalance: string;
  };
}

const CATEGORIES = [
  { value: "", label: "None" },
  { value: "star", label: "Star" },
  { value: "relationship", label: "Relationship" },
  { value: "marriage", label: "Marriage" },
  { value: "confidence", label: "Confidence" },
  { value: "friendly", label: "Friendly" },
];

export function GenderUsersView({ gender }: { gender: "male" | "female" }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [categoryTag, setCategoryTag] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const queryKey = [
    "admin",
    "users",
    gender,
    search,
    status,
    categoryTag,
    fromDate,
    toDate,
    limit,
    offset,
  ];

  const { data, isLoading, isError } = useQuery<UsersResponse>({
    queryKey,
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: UsersResponse;
      }>("/admin/users", {
        params: {
          gender,
          search: search || undefined,
          status: status !== "all" ? status : undefined,
          categoryTag:
            gender === "female" && categoryTag !== "all"
              ? categoryTag
              : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit,
          offset,
        },
      });
      return res.data.data;
    },
  });

  const suspendMutation = useMutation({
    mutationFn: async ({
      id,
      suspend,
      reason,
    }: {
      id: number;
      suspend: boolean;
      reason?: string;
    }) => {
      await apiClient.post(`/admin/users/${id}/suspension`, {
        suspend,
        reason,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users", gender] });
    },
  });

  const categoryMutation = useMutation({
    mutationFn: async ({
      id,
      category,
    }: {
      id: number;
      category: string | null;
    }) => {
      await apiClient.patch(`/admin/users/${id}/category`, {
        categoryTag: category,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users", gender] });
    },
  });

  const hardDeleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/users/${id}/hard-delete`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users", gender] });
    },
  });

  const handleReset = useCallback(() => {
    setSearch("");
    setStatus("all");
    setCategoryTag("all");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const users = data?.users ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          {gender === "male" ? "Male Users (Callers)" : "Female Companions"}
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {gender === "male"
            ? "Manage caller accounts, wallet balances, and account suspensions."
            : "Manage female companions, online status, discovery categories, and KYC state."}
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: gender === "male" ? "Total Male Users" : "Total Companions",
            value: (stats?.total ?? 0).toLocaleString("en-IN"),
            sublabel: `${stats?.active ?? 0} active accounts`,
            icon: <Users className="h-4 w-4" />,
          },
          {
            label: gender === "male" ? "Online Now" : "Online Companions",
            value: stats?.online ?? 0,
            sublabel:
              gender === "female"
                ? `${stats?.approvedKyc ?? 0} approved · ${stats?.pendingKyc ?? 0} pending KYC`
                : "Currently active via socket",
            tone: "emerald",
            icon: <UserCheck className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Total Wallet Float",
            value: `₹${parseFloat(stats?.totalWalletBalance || "0").toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
            sublabel:
              gender === "male" ? "Combined caller balance" : "Unwithdrawn earnings",
            tone: "primary",
            icon: <Wallet className="h-4 w-4 text-primary" />,
          },
          {
            label: "Suspended",
            value: stats?.suspended ?? 0,
            sublabel: "Blocked from login & calls",
            tone: (stats?.suspended ?? 0) > 0 ? "rose" : "default",
            icon: <ShieldAlert className="h-4 w-4 text-rose-500" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search by phone, nickname, CX ID, or UUID..."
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
              { value: "active", label: "Active" },
              { value: "online", label: "Online Now" },
              { value: "suspended", label: "Suspended" },
              ...(gender === "female"
                ? [
                    { value: "approved_kyc", label: "KYC Approved" },
                    { value: "pending_kyc", label: "KYC Pending" },
                    { value: "rejected_kyc", label: "KYC Rejected" },
                  ]
                : []),
            ],
          },
          ...(gender === "female"
            ? [
                {
                  label: "Category",
                  value: categoryTag,
                  onChange: (val: string) => {
                    setCategoryTag(val);
                    setOffset(0);
                  },
                  options: [
                    { value: "all", label: "All Categories" },
                    { value: "star", label: "Star" },
                    { value: "relationship", label: "Relationship" },
                    { value: "marriage", label: "Marriage" },
                    { value: "confidence", label: "Confidence" },
                    { value: "friendly", label: "Friendly" },
                  ],
                },
              ]
            : []),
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
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Status</th>
                {gender === "female" ? (
                  <th className="px-4 py-3">Category</th>
                ) : null}
                <th className="px-4 py-3 text-right">Wallet (₹)</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={gender === "female" ? 7 : 6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    Loading users...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td
                    colSpan={gender === "female" ? 7 : 6}
                    className="px-4 py-8 text-center text-rose-500"
                  >
                    Failed to load users. Please check backend connection.
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={gender === "female" ? 7 : 6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    No users match the current filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {u.nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {u.public_id || `#${u.id}`}
                        {u.primary_language ? ` · ${u.primary_language}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-foreground">
                      {u.phone}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.is_suspended ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-500">
                            Suspended
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500">
                            Active
                          </span>
                        )}
                        {u.is_online ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-500">
                            Online
                          </span>
                        ) : null}
                        {gender === "female" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground capitalize">
                            KYC: {u.onboarding_status}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    {gender === "female" ? (
                      <td className="px-4 py-3">
                        <select
                          value={u.category_tag || ""}
                          onChange={(e) =>
                            categoryMutation.mutate({
                              id: u.id,
                              category: e.target.value || null,
                            })
                          }
                          className="h-7 px-2 rounded-md border border-border bg-background text-[11px] text-foreground"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    ) : null}
                    <td className="px-4 py-3 text-right font-mono font-semibold text-foreground">
                      ₹{parseFloat(u.wallet_balance_inr || "0").toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground font-mono">
                      {new Date(u.created_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextSuspend = !u.is_suspended;
                            const reason = nextSuspend
                              ? window.prompt("Suspension reason:", "Policy violation") || undefined
                              : undefined;
                            if (nextSuspend && reason === undefined) return;
                            suspendMutation.mutate({
                              id: u.id,
                              suspend: nextSuspend,
                              reason,
                            });
                          }}
                          className={`h-7 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 border ${
                            u.is_suspended
                              ? "border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10"
                              : "border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
                          }`}
                        >
                          {u.is_suspended ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Unsuspend
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" /> Suspend
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Hard-delete ${u.nickname} (${u.phone})? Financial history will be reassigned to system sentinel.`,
                              )
                            ) {
                              hardDeleteMutation.mutate(u.id);
                            }
                          }}
                          className="h-7 px-2 rounded-md text-[11px] font-medium border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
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
