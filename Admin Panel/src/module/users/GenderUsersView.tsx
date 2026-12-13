"use client";

import React, { useEffect, useState, useCallback } from "react";
import { apiClient } from "@/lib/api";
import { Search, RefreshCw, ShieldCheck, Wallet } from "lucide-react";

interface AdminUserRow {
  id: number;
  uuid: string;
  public_id: string | null;
  phone: string;
  nickname: string;
  real_name: string | null;
  gender: "male" | "female";
  primary_language: string | null;
  category_tag: string | null;
  onboarding_status: string;
  is_suspended: number;
  is_online: number;
  wallet_balance_inr: string;
  created_at: string;
}

export function GenderUsersView({ gender }: { gender: "male" | "female" }) {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/admin/users", {
        params: { gender, search: search.trim() || undefined, limit: 100 },
      });
      setUsers(res.data?.data ?? []);
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoading(false);
    }
  }, [gender, search]);

  useEffect(() => {
    const t = setTimeout(loadUsers, 250);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const isFemale = gender === "female";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isFemale ? "Female Users (Companions)" : "Male Users (Callers)"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isFemale
              ? "Manage verified companions, online presence, categories, and earnings."
              : "Manage caller accounts, recharge balances, and account states."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search name, phone, CX ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 text-sm rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <button
            type="button"
            onClick={loadUsers}
            className="p-2 rounded-xl border border-border bg-card hover:bg-accent"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User / CX ID</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Language</th>
                {isFemale && <th className="px-4 py-3">Verification</th>}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">
                  {isFemale ? "Earnings Wallet" : "Balance"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    Loading {gender} users…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    No {gender} users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium">
                      <div>{u.nickname}</div>
                      <div className="text-xs text-muted-foreground">
                        {u.public_id ?? `#${u.id}`}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {u.phone}
                    </td>
                    <td className="px-4 py-3 uppercase text-xs font-semibold">
                      {u.primary_language ?? "-"}
                    </td>
                    {isFemale && (
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            u.onboarding_status === "approved"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : u.onboarding_status === "pending"
                                ? "bg-amber-500/10 text-amber-600"
                                : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          {u.onboarding_status}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.is_suspended
                            ? "bg-rose-500/10 text-rose-600"
                            : u.is_online
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {u.is_suspended
                          ? "Suspended"
                          : u.is_online
                            ? "Online"
                            : "Offline"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
                        ₹{Number(u.wallet_balance_inr).toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
