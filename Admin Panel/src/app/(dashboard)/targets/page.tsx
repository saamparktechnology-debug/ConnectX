"use client";

import React, { useEffect, useState, useCallback } from "react";
import { apiClient } from "@/lib/api";
import { Trophy, Plus, Trash2, Play, CheckCircle2 } from "lucide-react";

interface GlobalTargetItem {
  id: number;
  title: string;
  periodYear: number;
  periodMonth: number;
  targetMinutes: number;
  prizeAmount: string;
  isActive: boolean;
  notes: string | null;
  achieversCount: number;
  totalPaid: string;
}

interface ParticipantProgress {
  userId: number;
  publicId: string | null;
  nickname: string;
  phone: string;
  achievedMinutes: number;
  awardsCount: number;
  prizeEarned: string;
}

export default function TargetsAdminPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);

  const [targets, setTargets] = useState<GlobalTargetItem[]>([]);
  const [participants, setParticipants] = useState<ParticipantProgress[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState("");
  const [targetMinutes, setTargetMinutes] = useState("500");
  const [prizeAmount, setPrizeAmount] = useState("500");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/admin/targets", {
        params: { year, month },
      });
      setTargets(res.data?.data?.targets ?? []);
      setParticipants(res.data?.data?.participants ?? []);
    } catch (err) {
      console.error("Failed to fetch targets:", err);
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post("/admin/targets", {
        title: title.trim() || `${targetMinutes} Mins Monthly Challenge`,
        periodYear: year,
        periodMonth: month,
        targetMinutes: Number(targetMinutes),
        prizeAmount: Number(prizeAmount),
        isActive: true,
        notes: notes.trim() || undefined,
      });
      setTitle("");
      setNotes("");
      await fetchData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save target");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this target tier?")) return;
    try {
      await apiClient.delete(`/admin/targets/${id}`);
      await fetchData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Cannot delete target");
    }
  };

  const handleRunSweep = async () => {
    try {
      const res = await apiClient.post("/admin/targets/award", { year, month });
      alert(
        `Sweep complete: ${res.data?.data?.awarded ?? 0} prize(s) credited.`,
      );
      await fetchData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to run sweep");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-6 w-6 text-amber-500" />
            Female Monthly Prize Pool Targets
          </h1>
          <p className="text-sm text-muted-foreground">
            Set global talk-minute goals. Any female companion reaching the
            target automatically earns the fixed reward in her wallet.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {new Date(2000, m - 1, 1).toLocaleString("en-IN", {
                  month: "long",
                })}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 rounded-xl border border-border bg-card px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={handleRunSweep}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Play className="h-3.5 w-3.5" />
            Credit Achievers Now
          </button>
        </div>
      </div>

      {/* Create Global Target Form */}
      <form
        onSubmit={handleSaveTarget}
        className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <input
          type="text"
          placeholder="Title (e.g. Gold 500 Min Bonus)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={1}
          required
          placeholder="Target Minutes (e.g. 500)"
          value={targetMinutes}
          onChange={(e) => setTargetMinutes(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={1}
          step="0.01"
          required
          placeholder="Prize ₹ (e.g. 500)"
          value={prizeAmount}
          onChange={(e) => setPrizeAmount(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          type="text"
          placeholder="Notes (optional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {saving ? "Saving…" : "Set Global Target"}
        </button>
      </form>

      {/* Active Global Tiers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {targets.map((t) => (
          <div
            key={t.id}
            className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase text-primary">
                  {t.title}
                </span>
                <div className="text-2xl font-extrabold mt-1">
                  {t.targetMinutes} mins → ₹{Number(t.prizeAmount).toFixed(0)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(t.id)}
                className="text-muted-foreground hover:text-rose-500 p-1"
                title="Delete target"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
              <span>Achievers: {t.achieversCount}</span>
              <span>Total Paid: ₹{Number(t.totalPaid).toFixed(2)}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Female Users Progress Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border font-semibold text-sm">
          Companion Progress ({month}/{year})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Companion</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Talk Minutes</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3 text-right">Prize Earned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    Loading progress…
                  </td>
                </tr>
              ) : (
                participants.map((p) => {
                  const topTarget =
                    targets.length > 0
                      ? targets[targets.length - 1].targetMinutes
                      : 500;
                  const pct = Math.min(
                    100,
                    Math.round((p.achievedMinutes / topTarget) * 100),
                  );
                  return (
                    <tr key={p.userId} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        {p.nickname}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({p.publicId ?? `#${p.userId}`})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.phone}
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {p.achievedMinutes} / {topTarget} min
                      </td>
                      <td className="px-4 py-3 w-48">
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600">
                        {p.awardsCount > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" />₹
                            {Number(p.prizeEarned).toFixed(2)}
                          </span>
                        ) : (
                          "—"
                        )}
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
