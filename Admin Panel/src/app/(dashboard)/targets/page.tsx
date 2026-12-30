"use client";

import { useEffect, useState, useCallback } from "react";
import { apiClient } from "@/lib/api";
import {
  Trophy,
  Plus,
  Trash2,
  Play,
  Users,
  Award,
  Coins,
} from "lucide-react";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";

interface GlobalTargetItem {
  id: number;
  title: string;
  periodYear: number;
  periodMonth: number;
  targetMinutes: number;
  prizeAmount: string;
  isActive: boolean;
  notes: string | null;
  awardsCount: number;
}

interface ParticipantProgress {
  userId: number;
  publicId: string | null;
  nickname: string;
  phone: string;
  achievedMinutes: number;
  progressPct: number;
  awardsCount: number;
  totalPrizeWon: string;
}

interface TargetsStats {
  totalTargets: number;
  activeTargets: number;
  totalPrizePool: string;
  totalAwardsGranted: number;
  totalAwardedAmount: string;
  activeParticipants: number;
}

export default function TargetsAdminPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [targets, setTargets] = useState<GlobalTargetItem[]>([]);
  const [participants, setParticipants] = useState<ParticipantProgress[]>([]);
  const [stats, setStats] = useState<TargetsStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [targetMinutes, setTargetMinutes] = useState("600");
  const [prizeAmount, setPrizeAmount] = useState("500");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchTargets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/admin/targets", {
        params: {
          year,
          month,
          search: search || undefined,
          status: status !== "all" ? status : undefined,
        },
      });
      const d = res.data.data;
      setTargets(d.targets ?? []);
      setParticipants(d.participants ?? []);
      setStats(d.stats ?? null);
    } catch {
      setError("Failed to load monthly prize targets.");
    } finally {
      setLoading(false);
    }
  }, [year, month, search, status]);

  useEffect(() => {
    void fetchTargets();
  }, [fetchTargets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await apiClient.post("/admin/targets", {
        title: title.trim(),
        periodYear: year,
        periodMonth: month,
        targetMinutes: parseInt(targetMinutes, 10),
        prizeAmount: parseFloat(prizeAmount),
        isActive: true,
        notes: notes.trim() || undefined,
      });
      setTitle("");
      setNotes("");
      await fetchTargets();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this target?")) return;
    await apiClient.delete(`/admin/targets/${id}`);
    await fetchTargets();
  };

  const handleRunAwardSweep = async () => {
    const res = await apiClient.post("/admin/targets/award", { year, month });
    window.alert(
      `Award sweep complete: ${res.data.data?.awardedCount ?? 0} prizes credited.`,
    );
    await fetchTargets();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Monthly Prize Targets
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Configure companion monthly minute milestones and monitor live
            leaderboard awards.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
            className="h-9 px-2.5 rounded-lg border border-border bg-card text-xs text-foreground"
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                Month {m}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value, 10) || now.getUTCFullYear())}
            className="h-9 w-24 px-2.5 rounded-lg border border-border bg-card text-xs font-mono text-foreground"
          />
          <button
            type="button"
            onClick={handleRunAwardSweep}
            className="h-9 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
          >
            <Play className="h-3.5 w-3.5" />
            Run Award Sweep
          </button>
        </div>
      </div>

      <StatsGrid
        isLoading={loading}
        items={[
          {
            label: "Active Targets",
            value: stats?.activeTargets ?? 0,
            sublabel: `${stats?.totalTargets ?? 0} configured for ${month}/${year}`,
            icon: <Trophy className="h-4 w-4 text-amber-500" />,
          },
          {
            label: "Total Prize Pool",
            value: `₹${parseFloat(stats?.totalPrizePool || "0").toFixed(2)}`,
            sublabel: "Sum of active tier prizes",
            tone: "primary",
            icon: <Coins className="h-4 w-4 text-primary" />,
          },
          {
            label: "Prizes Awarded",
            value: `₹${parseFloat(stats?.totalAwardedAmount || "0").toFixed(2)}`,
            sublabel: `${stats?.totalAwardsGranted ?? 0} awards granted`,
            tone: "emerald",
            icon: <Award className="h-4 w-4 text-emerald-500" />,
          },
          {
            label: "Active Companions",
            value: stats?.activeParticipants ?? 0,
            sublabel: "With >= 1 billed minute this month",
            tone: "sky",
            icon: <Users className="h-4 w-4 text-sky-500" />,
          },
        ]}
      />

      {/* Create Target Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
      >
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Target Title
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Silver 600 Min"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Target Minutes
          </label>
          <input
            type="number"
            required
            min={1}
            value={targetMinutes}
            onChange={(e) => setTargetMinutes(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Prize Amount (₹)
          </label>
          <input
            type="number"
            required
            min={1}
            step="0.01"
            value={prizeAmount}
            onChange={(e) => setPrizeAmount(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs font-mono text-foreground"
          />
        </div>
        <div>
          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
            Notes (optional)
          </label>
          <input
            type="text"
            placeholder="Milestone note"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-border bg-background text-xs text-foreground"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Add Target"}
        </button>
      </form>

      {/* Targets List */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {targets.map((t) => (
          <div
            key={t.id}
            className="rounded-xl border border-border bg-card p-4 flex items-start justify-between gap-2"
          >
            <div>
              <div className="text-sm font-semibold text-foreground">
                {t.title}
              </div>
              <div className="text-xs font-mono text-primary mt-1">
                {t.targetMinutes} mins → ₹{parseFloat(t.prizeAmount).toFixed(2)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {t.awardsCount} achievers awarded
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(t.id)}
              className="p-1.5 rounded-md border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
              title="Delete target"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Participant Leaderboard Filter Bar */}
      <TableFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter companions by nickname, CX ID, or phone..."
        showDateRange={false}
        selects={[
          {
            label: "Progress",
            value: status,
            onChange: setStatus,
            options: [
              { value: "all", label: "All Companions" },
              { value: "awarded", label: "Awarded" },
              { value: "in_progress", label: "In Progress (>0 min)" },
              { value: "zero", label: "0 Minutes" },
            ],
          },
        ]}
        onReset={() => {
          setSearch("");
          setStatus("all");
        }}
      />

      {/* Leaderboard Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-3">Companion</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Achieved Minutes</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3 text-right">Awards</th>
                <th className="px-4 py-3 text-right">Prize Won (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    Loading leaderboard...
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-rose-500">
                    {error}
                  </td>
                </tr>
              ) : participants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No companions found for the selected filters.
                  </td>
                </tr>
              ) : (
                participants.map((p) => (
                  <tr key={p.userId} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {p.nickname}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {p.publicId || `#${p.userId}`}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">{p.phone}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {p.achievedMinutes} min
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${p.progressPct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {p.progressPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {p.awardsCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-500">
                      ₹{parseFloat(p.totalPrizeWon || "0").toFixed(2)}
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
