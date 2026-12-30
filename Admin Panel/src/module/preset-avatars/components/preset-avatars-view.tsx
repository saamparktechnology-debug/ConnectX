"use client";

import { useState, useRef, type ChangeEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Image as ImageIcon,
  CheckCircle2,
  User,
  UserCheck,
  Users,
  Plus,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { apiClient } from "@/lib/api";
import { StatsGrid } from "@/components/common/StatsGrid";
import { TableFilterBar } from "@/components/common/TableFilterBar";

type AvatarGender = "male" | "female" | "all";

interface PresetAvatarItem {
  id: number;
  label: string;
  gender: AvatarGender;
  filename: string;
  relativePath: string;
  url: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

interface PresetAvatarsResponse {
  avatars: PresetAvatarItem[];
  total: number;
  stats: {
    totalAvatars: number;
    activeAvatars: number;
    inactiveAvatars: number;
    maleAvatars: number;
    femaleAvatars: number;
    unisexAvatars: number;
  };
}

export function PresetAvatarsView() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all_filter");
  const [statusFilter, setStatusFilter] = useState("all");

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [label, setLabel] = useState("");
  const [gender, setGender] = useState<AvatarGender>("male");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery<PresetAvatarsResponse>({
    queryKey: ["admin", "preset-avatars", search, genderFilter, statusFilter],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: PresetAvatarsResponse;
      }>("/admin/preset-avatars", {
        params: {
          search: search || undefined,
          gender: genderFilter !== "all_filter" ? genderFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          limit: 100,
        },
      });
      return res.data.data;
    },
  });

  const resetForm = () => {
    setEditingId(null);
    setLabel("");
    setGender("male");
    setSortOrder("0");
    setIsActive(true);
    setSelectedFile(null);
    setPreviewUrl(null);
    setFormError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setFormError(null);
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setFormError("Only PNG, JPG, or WEBP images are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError(
        "Image must be smaller than 2 MB (recommended 256×256 PNG/WEBP).",
      );
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (!label.trim()) {
      setLabel(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!editingId && !selectedFile) {
        throw new Error("Please choose an avatar image file to upload.");
      }
      const fd = new FormData();
      fd.append("label", label.trim() || "Preset Avatar");
      fd.append("gender", gender);
      fd.append("sortOrder", String(parseInt(sortOrder, 10) || 0));
      fd.append("isActive", String(isActive));
      if (selectedFile) {
        fd.append("image", selectedFile);
      }

      if (editingId) {
        await apiClient.patch(`/admin/preset-avatars/${editingId}`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        await apiClient.post("/admin/preset-avatars", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "preset-avatars"] });
      resetForm();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : "Failed to save preset avatar.";
      setFormError(msg);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({
      id,
      nextActive,
    }: {
      id: number;
      nextActive: boolean;
    }) => {
      await apiClient.patch(`/admin/preset-avatars/${id}`, {
        isActive: nextActive,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "preset-avatars"] });
    },
  });

  const quickGenderMutation = useMutation({
    mutationFn: async ({
      id,
      nextGender,
    }: {
      id: number;
      nextGender: AvatarGender;
    }) => {
      await apiClient.patch(`/admin/preset-avatars/${id}`, {
        gender: nextGender,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "preset-avatars"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/admin/preset-avatars/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "preset-avatars"] });
      if (editingId) resetForm();
    },
  });

  const startEdit = (item: PresetAvatarItem) => {
    setEditingId(item.id);
    setLabel(item.label);
    setGender(item.gender);
    setSortOrder(String(item.sortOrder));
    setIsActive(item.isActive);
    setSelectedFile(null);
    setPreviewUrl(item.url);
    setFormError(null);
  };

  const stats = data?.stats;
  const avatars = data?.avatars ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Preset Avatar Master
        </h1>
        <p className="text-sm text-muted-foreground">
          Upload and assign gender-specific preset avatar icons shown during
          signup and profile editing.
        </p>
      </div>

      <StatsGrid
        isLoading={isLoading}
        columns={5}
        items={[
          {
            label: "Total Avatars",
            value: stats?.totalAvatars ?? 0,
            icon: <ImageIcon className="h-4 w-4" />,
            tone: "primary",
          },
          {
            label: "Active",
            value: stats?.activeAvatars ?? 0,
            icon: <CheckCircle2 className="h-4 w-4" />,
            tone: "emerald",
          },
          {
            label: "Male Only",
            value: stats?.maleAvatars ?? 0,
            icon: <User className="h-4 w-4" />,
            tone: "sky",
          },
          {
            label: "Female Only",
            value: stats?.femaleAvatars ?? 0,
            icon: <UserCheck className="h-4 w-4" />,
            tone: "rose",
          },
          {
            label: "Unisex (All)",
            value: stats?.unisexAvatars ?? 0,
            icon: <Users className="h-4 w-4" />,
            tone: "amber",
          },
        ]}
      />

      {/* Create / Edit Card */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">
            {editingId
              ? `Edit Avatar #${editingId}`
              : "Upload New Preset Avatar"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end">
          {/* Preview + File Input */}
          <div className="md:col-span-3 flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 rounded-full border border-border bg-muted flex items-center justify-center overflow-hidden">
              {previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                {selectedFile
                  ? "Change Image"
                  : editingId
                    ? "Replace Image"
                    : "Choose Image"}
              </button>
              <p className="mt-1 text-[11px] text-muted-foreground truncate">
                {selectedFile ? selectedFile.name : "PNG/JPG/WEBP · max 2 MB"}
              </p>
            </div>
          </div>

          {/* Label */}
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Cool Headphones"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Gender */}
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Gender Target
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as AvatarGender)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <option value="male">Male Only</option>
              <option value="female">Female Only</option>
              <option value="all">Both (All)</option>
            </select>
          </div>

          {/* Sort Order */}
          <div className="md:col-span-1">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Order
            </label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Active toggle + Submit */}
          <div className="md:col-span-3 flex items-center justify-end gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              Active
            </label>
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" />
              {saveMutation.isPending
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Add Avatar"}
            </button>
          </div>
        </div>

        {formError && (
          <p className="mt-3 text-xs font-medium text-destructive">
            {formError}
          </p>
        )}
      </div>

      {/* Filters */}
      <TableFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by label or filename..."
        showDateRange={false}
        selects={[
          {
            label: "Gender",
            value: genderFilter,
            onChange: setGenderFilter,
            options: [
              { label: "All Genders", value: "all_filter" },
              { label: "Male Only", value: "male" },
              { label: "Female Only", value: "female" },
              { label: "Both (Unisex)", value: "all" },
            ],
          },
          {
            label: "Status",
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { label: "All Status", value: "all" },
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
            ],
          },
        ]}
        onReset={() => {
          setSearch("");
          setGenderFilter("all_filter");
          setStatusFilter("all");
        }}
      />

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        {isError ? (
          <div className="p-8 text-center text-sm text-destructive">
            Failed to load preset avatars. Check backend connection.
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Loading preset avatars...
          </div>
        ) : avatars.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No preset avatars match your filters. Upload one above or run seed.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Preview</th>
                  <th className="px-4 py-3">Label & File</th>
                  <th className="px-4 py-3">Gender Assignment</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {avatars.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="h-12 w-12 rounded-full border border-border bg-muted overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={item.label}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {item.label}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">
                        {item.filename}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={item.gender}
                        disabled={quickGenderMutation.isPending}
                        onChange={(e) =>
                          quickGenderMutation.mutate({
                            id: item.id,
                            nextGender: e.target.value as AvatarGender,
                          })
                        }
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
                      >
                        <option value="male">Male Only</option>
                        <option value="female">Female Only</option>
                        <option value="all">Both (All)</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      #{item.sortOrder}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleMutation.mutate({
                            id: item.id,
                            nextActive: !item.isActive,
                          })
                        }
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          item.isActive
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {item.isActive ? "Active" : "Hidden"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title="Edit avatar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete "${item.label}"?`)) {
                              deleteMutation.mutate(item.id);
                            }
                          }}
                          className="rounded-lg border border-border p-1.5 text-destructive hover:bg-destructive/10"
                          title="Delete avatar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
