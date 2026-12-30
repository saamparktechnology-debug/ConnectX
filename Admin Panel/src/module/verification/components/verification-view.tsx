"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Clock, CheckCircle2, XCircle } from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";
import { PaginationBar } from "@/components/common/PaginationBar";

interface VerificationRow {
  id: number;
  uuid: string;
  user_id: number;
  user_nickname: string;
  user_real_name: string | null;
  user_phone: string;
  user_public_id: string | null;
  primary_language: string | null;
  voice_url: string;
  voice_duration_sec: number;
  status: string;
  rejection_reason_code: string | null;
  rejection_reason_note: string | null;
  created_at: string;
}

interface VerificationResponse {
  submissions: VerificationRow[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    totalCount: number;
  };
}

export function VerificationView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("pending");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [limit, setLimit] = useState(25);
  const [offset, setOffset] = useState(0);

  const { data, isLoading, isError } = useQuery<VerificationResponse>({
    queryKey: [
      "admin",
      "verifications",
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
        data: VerificationResponse;
      }>("/admin/verifications", {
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

  const reviewMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      reasonCode,
      reasonNote,
    }: {
      id: number;
      action: "approve" | "reject";
      reasonCode?: string;
      reasonNote?: string;
    }) => {
      await apiClient.post(`/admin/verifications/${id}/review`, {
        action,
        reasonCode,
        reasonNote,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "verifications"] });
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
  const rows = data?.submissions ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-5">
      <div className="border-b border-border pb-4">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Voice KYC Verification Queue
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Listen to companion voice recordings and approve or reject KYC
          onboarding.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        items={[
          {
            label: "Pending Review",
            value: stats?.pendingCount ?? 0,
            sublabel: "Awaiting audio verification",
            tone: (stats?.pendingCount ?? 0) > 0 ? "amber" : "default",
            icon: <Clock className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Approved KYC",
            value: stats?.approvedCount ?? 0,
            sublabel: "Cleared to go online",
            tone: "emerald",
            icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Rejected KYC",
            value: stats?.rejectedCount ?? 0,
            sublabel: "Requested re-submission",
            tone: "rose",
            icon: <XCircle className="h-4 w-4 text-rose-500" />,
          },
          {
            label: "Total Submissions",
            value: stats?.totalCount ?? 0,
            sublabel: "All-time voice notes",
            icon: <ShieldCheck className="h-4 w-4 text-primary" />,
          },
        ]}
      />

      <TableFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setOffset(0);
        }}
        searchPlaceholder="Search companion nickname, phone, CX ID, or UUID..."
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
              { value: "approved", label: "Approved" },
              { value: "rejected", label: "Rejected" },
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
                <th className="px-4 py-3">Voice Recording</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Loading KYC submissions...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-rose-500">
                    Failed to load KYC queue.
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No voice KYC submissions match your filters.
                  </td>
                </tr>
              ) : (
                rows.map((v) => (
                  <tr key={v.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {v.user_nickname}{" "}
                        {v.user_public_id ? `(${v.user_public_id})` : ""}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {v.user_phone}
                        {v.primary_language ? ` · ${v.primary_language}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <audio
                        controls
                        preload="none"
                        src={v.voice_url}
                        className="h-8 max-w-[240px]"
                      />
                      <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                        {v.voice_duration_sec}s audio
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          v.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-500"
                            : v.status === "pending"
                              ? "bg-amber-500/15 text-amber-500"
                              : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {v.status}
                      </span>
                      {v.rejection_reason_note ? (
                        <div className="text-[10px] text-rose-400 mt-1">
                          {v.rejection_reason_note}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(v.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {v.status === "pending" ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              reviewMutation.mutate({
                                id: v.id,
                                action: "approve",
                              })
                            }
                            className="h-7 px-2.5 rounded-md bg-emerald-600 text-white text-[11px] font-medium hover:opacity-90"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const note = window.prompt(
                                "Rejection note for companion:",
                                "Audio unclear, please re-record in a quiet room.",
                              );
                              if (note !== null) {
                                reviewMutation.mutate({
                                  id: v.id,
                                  action: "reject",
                                  reasonCode: "AUDIO_UNCLEAR",
                                  reasonNote: note.trim() || undefined,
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
                          Reviewed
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
