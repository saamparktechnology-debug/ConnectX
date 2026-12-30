"use client";

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert, Clock, Users, Activity } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface AuditLogRow {
  id: number;
  admin_id: number;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  ip_address: string | null;
  created_at: string;
  admin_email: string;
}

interface AuditLogsResponse {
  logs: AuditLogRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    totalLogs: number;
    todayLogs: number;
    uniqueAdmins: number;
    distinctActions: number;
  };
}

export function AuditLogsView() {
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<AuditLogsResponse>({
    queryKey: [
      "admin",
      "audit-logs",
      search,
      entityType,
      fromDate,
      toDate,
      limit,
      offset,
    ],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: AuditLogsResponse;
      }>("/admin/audit-logs", {
        params: {
          search: search || undefined,
          entityType: entityType !== "all" ? entityType : undefined,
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
    setEntityType("all");
    setFromDate("");
    setToDate("");
    setOffset(0);
  }, []);

  const stats = data?.stats;
  const logs = data?.logs ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Admin Audit Logs
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Tamper-evident trail of administrative actions, settlements, and
          overrides.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Matching Audit Events",
            value: (stats?.totalLogs ?? 0).toLocaleString("en-IN"),
            sublabel: "Filtered log entries",
            icon: <ShieldAlert className="h-4 w-4 text-primary" />,
          },
          {
            label: "Events Today",
            value: stats?.todayLogs ?? 0,
            sublabel: "Since 00:00 UTC",
            tone: "sky",
            icon: <Clock className="h-4 w-4 text-sky-500" />,
          },
          {
            label: "Active Admins",
            value: stats?.uniqueAdmins ?? 0,
            sublabel: "Distinct admin actors",
            tone: "emerald",
            icon: <Users className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Action Types",
            value: stats?.distinctActions ?? 0,
            sublabel: "Unique mutation categories",
            icon: <Activity className="h-4 w-4" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search action, entity ID, or admin email..."
        selects={[
          {
            label: "Entity",
            value: entityType,
            onChange: (val) => {
              setEntityType(val);
              setOffset(0);
            },
            options: [
              { value: "all", label: "All Entities" },
              { value: "user", label: "User" },
              { value: "withdrawal", label: "Withdrawal" },
              { value: "recharge", label: "Recharge" },
              { value: "verification_submission", label: "Voice KYC" },
              { value: "promotion", label: "Promotion" },
              { value: "global_target", label: "Target" },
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
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading audit logs...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-rose-500">
                    Failed to load audit logs.
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No audit log entries match your filters.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {l.admin_email}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-primary/15 text-primary">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">
                      {l.target_type} #{l.target_id}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground max-w-md truncate">
                      {l.details || "—"}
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
