import fs from "node:fs";
import path from "node:path";
import type { Prisma, PresetAvatarGender } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";

const PRESET_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function resolvePublicBase(requestOrigin?: string): string {
  const configured = env.PUBLIC_BASE_URL?.trim();
  const isLocalConfigured =
    !configured ||
    configured.includes("localhost") ||
    configured.includes("127.0.0.1");
  return (
    !isLocalConfigured
      ? configured!
      : requestOrigin || configured || `http://localhost:${env.PORT}`
  ).replace(/\/+$/, "");
}

function normalizeGender(value: unknown): PresetAvatarGender {
  const g = String(value ?? "all").trim().toLowerCase();
  if (g === "male" || g === "female" || g === "all") {
    return g;
  }
  throw new AppError(
    400,
    "INVALID_GENDER",
    "Gender must be 'male', 'female', or 'all'.",
  );
}

function parseBool(value: unknown, fallback = true): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "true" || v === "1") return true;
    if (v === "false" || v === "0") return false;
  }
  return fallback;
}

function formatAvatar(
  row: {
    id: number;
    label: string;
    gender: PresetAvatarGender;
    filename: string;
    relativePath: string;
    sortOrder: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  },
  publicBase: string,
) {
  const rel = row.relativePath.startsWith("/")
    ? row.relativePath
    : `/${row.relativePath}`;
  return {
    id: row.id,
    label: row.label,
    gender: row.gender,
    filename: row.filename,
    relativePath: rel,
    url: `${publicBase}${rel}`,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PresetAvatarsService {
  /**
   * Public endpoint for Mobile App (signup & edit profile).
   * Filters by gender (`male` -> male + all, `female` -> female + all).
   * Falls back to disk files in uploads/presets if DB table has not been seeded yet.
   */
  static async listPublic(gender?: string, requestOrigin?: string) {
    const publicBase = resolvePublicBase(requestOrigin);
    const totalCount = await prisma.presetAvatar.count();

    if (totalCount === 0) {
      const presetsDir = path.resolve(process.cwd(), "uploads", "presets");
      if (!fs.existsSync(presetsDir)) return [];
      const files = fs
        .readdirSync(presetsDir)
        .filter((f) => PRESET_EXTS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      return files.map((filename, idx) => {
        const baseName = path.parse(filename).name;
        return {
          id: idx + 1,
          label: `Avatar ${baseName}`,
          gender: "all" as const,
          filename,
          url: `${publicBase}/uploads/presets/${encodeURIComponent(filename)}`,
        };
      });
    }

    const normalizedGender = gender?.trim().toLowerCase();
    const where: Prisma.PresetAvatarWhereInput = { isActive: true };
    if (normalizedGender === "male" || normalizedGender === "female") {
      where.gender = { in: [normalizedGender, "all"] };
    }

    const rows = await prisma.presetAvatar.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });

    return rows.map((row) => ({
      id: String(row.id),
      label: row.label,
      gender: row.gender,
      filename: row.filename,
      url: `${publicBase}${row.relativePath.startsWith("/") ? row.relativePath : `/${row.relativePath}`}`,
    }));
  }

  /**
   * Admin list with standard backend filters + KPI stats.
   */
  static async listAdmin(
    query: {
      search?: string;
      gender?: string;
      status?: string;
      limit?: number;
      offset?: number;
    },
    requestOrigin?: string,
  ) {
    const publicBase = resolvePublicBase(requestOrigin);
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
    const offset = Math.max(query.offset ?? 0, 0);

    const where: Prisma.PresetAvatarWhereInput = {};
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { label: { contains: q } },
        { filename: { contains: q } },
      ];
    }
    if (
      query.gender &&
      ["male", "female", "all"].includes(query.gender.toLowerCase())
    ) {
      where.gender = query.gender.toLowerCase() as PresetAvatarGender;
    }
    if (query.status === "active") {
      where.isActive = true;
    } else if (query.status === "inactive") {
      where.isActive = false;
    }

    const [
      rows,
      total,
      totalAvatars,
      activeAvatars,
      maleAvatars,
      femaleAvatars,
      unisexAvatars,
    ] = await Promise.all([
      prisma.presetAvatar.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        take: limit,
        skip: offset,
      }),
      prisma.presetAvatar.count({ where }),
      prisma.presetAvatar.count(),
      prisma.presetAvatar.count({ where: { isActive: true } }),
      prisma.presetAvatar.count({ where: { gender: "male" } }),
      prisma.presetAvatar.count({ where: { gender: "female" } }),
      prisma.presetAvatar.count({ where: { gender: "all" } }),
    ]);

    return {
      avatars: rows.map((r) => formatAvatar(r, publicBase)),
      total,
      limit,
      offset,
      stats: {
        totalAvatars,
        activeAvatars,
        inactiveAvatars: totalAvatars - activeAvatars,
        maleAvatars,
        femaleAvatars,
        unisexAvatars,
      },
    };
  }

  static async create(
    adminId: number,
    input: {
      label?: string;
      gender?: string;
      sortOrder?: number | string;
      isActive?: boolean | string;
    },
    file: Express.Multer.File | undefined,
    requestOrigin?: string,
  ) {
    if (!file) {
      throw new AppError(
        400,
        "IMAGE_REQUIRED",
        "Please upload a PNG, JPG, or WEBP avatar image.",
      );
    }

    const label =
      (input.label ?? "").trim() ||
      path
        .parse(file.originalname)
        .name.replace(/[-_]+/g, " ")
        .trim() ||
      "Preset Avatar";
    const gender = normalizeGender(input.gender);
    const sortOrder = Number.isFinite(Number(input.sortOrder))
      ? parseInt(String(input.sortOrder), 10)
      : 0;
    const isActive = parseBool(input.isActive, true);
    const relativePath = `/uploads/presets/${encodeURIComponent(file.filename)}`;

    const created = await prisma.presetAvatar.create({
      data: {
        label: label.slice(0, 100),
        gender,
        filename: file.filename,
        relativePath,
        sortOrder,
        isActive,
      },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: "PRESET_AVATAR_CREATED",
        entityType: "preset_avatar",
        entityId: String(created.id),
        afterState: {
          label: created.label,
          gender: created.gender,
          filename: created.filename,
          sortOrder: created.sortOrder,
          isActive: created.isActive,
        },
      },
    });

    return formatAvatar(created, resolvePublicBase(requestOrigin));
  }

  static async update(
    adminId: number,
    id: number,
    input: {
      label?: string;
      gender?: string;
      sortOrder?: number | string;
      isActive?: boolean | string;
    },
    file: Express.Multer.File | undefined,
    requestOrigin?: string,
  ) {
    const existing = await prisma.presetAvatar.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "AVATAR_NOT_FOUND", "Preset avatar not found.");
    }

    const data: Prisma.PresetAvatarUpdateInput = {};
    if (typeof input.label === "string" && input.label.trim().length > 0) {
      data.label = input.label.trim().slice(0, 100);
    }
    if (input.gender !== undefined) {
      data.gender = normalizeGender(input.gender);
    }
    if (input.sortOrder !== undefined && input.sortOrder !== "") {
      data.sortOrder = parseInt(String(input.sortOrder), 10) || 0;
    }
    if (input.isActive !== undefined) {
      data.isActive = parseBool(input.isActive, existing.isActive);
    }

    let oldFilenameToDelete: string | null = null;
    if (file) {
      data.filename = file.filename;
      data.relativePath = `/uploads/presets/${encodeURIComponent(file.filename)}`;
      if (existing.filename && existing.filename !== file.filename) {
        oldFilenameToDelete = existing.filename;
      }
    }

    const updated = await prisma.presetAvatar.update({
      where: { id },
      data,
    });

    if (oldFilenameToDelete) {
      const otherRef = await prisma.presetAvatar.count({
        where: { filename: oldFilenameToDelete, id: { not: id } },
      });
      if (otherRef === 0) {
        const oldPath = path.resolve(
          process.cwd(),
          "uploads",
          "presets",
          oldFilenameToDelete,
        );
        fs.unlink(oldPath, () => undefined);
      }
    }

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: "PRESET_AVATAR_UPDATED",
        entityType: "preset_avatar",
        entityId: String(id),
        beforeState: {
          label: existing.label,
          gender: existing.gender,
          filename: existing.filename,
          sortOrder: existing.sortOrder,
          isActive: existing.isActive,
        },
        afterState: {
          label: updated.label,
          gender: updated.gender,
          filename: updated.filename,
          sortOrder: updated.sortOrder,
          isActive: updated.isActive,
        },
      },
    });

    return formatAvatar(updated, resolvePublicBase(requestOrigin));
  }

  static async remove(adminId: number, id: number) {
    const existing = await prisma.presetAvatar.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "AVATAR_NOT_FOUND", "Preset avatar not found.");
    }

    await prisma.presetAvatar.delete({ where: { id } });

    const otherRef = await prisma.presetAvatar.count({
      where: { filename: existing.filename },
    });
    if (otherRef === 0) {
      const filePath = path.resolve(
        process.cwd(),
        "uploads",
        "presets",
        existing.filename,
      );
      fs.unlink(filePath, () => undefined);
    }

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: "PRESET_AVATAR_DELETED",
        entityType: "preset_avatar",
        entityId: String(id),
        beforeState: {
          label: existing.label,
          gender: existing.gender,
          filename: existing.filename,
        },
      },
    });

    return { deleted: true, id };
  }
}
