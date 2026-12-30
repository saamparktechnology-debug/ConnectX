import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";

export interface RechargeTierPayload {
  title?: string | null;
  minAmount: number;
  bonusPercent: number;
  badgeText?: string | null;
  isFeatured?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

function serializeTier(t: {
  id: number;
  title: string | null;
  minAmount: Prisma.Decimal;
  bonusPercent: Prisma.Decimal;
  badgeText: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: t.id,
    title: t.title,
    minAmount: Number(t.minAmount),
    bonusPercent: Number(t.bonusPercent),
    badgeText: t.badgeText,
    isFeatured: t.isFeatured,
    isActive: t.isActive,
    sortOrder: t.sortOrder,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export class RechargeTiersService {
  static async listActiveTiers() {
    const rows = await prisma.rechargeBonusTier.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { minAmount: "asc" }],
    });
    return rows.map(serializeTier);
  }

  static async listAllTiers(filters?: {
    search?: string;
    status?: string;
    featured?: string;
  }) {
    const where: Prisma.RechargeBonusTierWhereInput = {};
    if (filters?.status === "active") where.isActive = true;
    else if (filters?.status === "inactive") where.isActive = false;

    if (filters?.featured === "featured") where.isFeatured = true;
    else if (filters?.featured === "standard") where.isFeatured = false;

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      const num = Number(q);
      where.OR = [
        { title: { contains: q } },
        { badgeText: { contains: q } },
        ...(Number.isFinite(num) && num > 0
          ? [{ minAmount: { equals: new Prisma.Decimal(num.toFixed(2)) } }]
          : []),
      ];
    }

    const [rows, totalCount, activeCount, featuredCount, agg] =
      await Promise.all([
        prisma.rechargeBonusTier.findMany({
          where,
          orderBy: [{ sortOrder: "asc" }, { minAmount: "asc" }],
        }),
        prisma.rechargeBonusTier.count(),
        prisma.rechargeBonusTier.count({ where: { isActive: true } }),
        prisma.rechargeBonusTier.count({ where: { isFeatured: true } }),
        prisma.rechargeBonusTier.aggregate({
          where: { isActive: true },
          _max: { bonusPercent: true },
          _min: { minAmount: true },
        }),
      ]);

    return {
      tiers: rows.map(serializeTier),
      total: rows.length,
      stats: {
        totalTiers: totalCount,
        activeTiers: activeCount,
        inactiveTiers: totalCount - activeCount,
        featuredTiers: featuredCount,
        maxBonusPercent: Number(agg._max.bonusPercent ?? 0),
        lowestThreshold: Number(agg._min.minAmount ?? 0),
      },
    };
  }

  static async findBestTierForAmount(
    tx: Prisma.TransactionClient,
    baseAmount: number,
  ) {
    const tier = await tx.rechargeBonusTier.findFirst({
      where: {
        isActive: true,
        minAmount: { lte: new Prisma.Decimal(baseAmount.toFixed(2)) },
      },
      orderBy: [{ minAmount: "desc" }, { bonusPercent: "desc" }],
    });
    if (!tier || Number(tier.bonusPercent) <= 0) return null;

    const bonusAmount = Number(
      ((baseAmount * Number(tier.bonusPercent)) / 100).toFixed(2),
    );
    if (bonusAmount <= 0) return null;

    return {
      tierId: tier.id,
      title: tier.title,
      minAmount: Number(tier.minAmount),
      bonusPercent: Number(tier.bonusPercent),
      bonusAmount,
    };
  }

  static async createTier(payload: RechargeTierPayload) {
    if (!Number.isFinite(payload.minAmount) || payload.minAmount <= 0) {
      throw new AppError(400, "INVALID_AMOUNT", "minAmount must be positive.");
    }
    if (!Number.isFinite(payload.bonusPercent) || payload.bonusPercent < 0) {
      throw new AppError(
        400,
        "INVALID_BONUS",
        "bonusPercent must be zero or positive.",
      );
    }

    const created = await prisma.rechargeBonusTier.create({
      data: {
        title: payload.title?.trim() || null,
        minAmount: new Prisma.Decimal(payload.minAmount.toFixed(2)),
        bonusPercent: new Prisma.Decimal(payload.bonusPercent.toFixed(2)),
        badgeText: payload.badgeText?.trim() || null,
        isFeatured: Boolean(payload.isFeatured),
        isActive: payload.isActive !== false,
        sortOrder: payload.sortOrder ?? 0,
      },
    });
    return serializeTier(created);
  }

  static async updateTier(id: number, payload: Partial<RechargeTierPayload>) {
    const existing = await prisma.rechargeBonusTier.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "TIER_NOT_FOUND", "Recharge bonus tier not found.");
    }

    const updated = await prisma.rechargeBonusTier.update({
      where: { id },
      data: {
        ...(payload.title !== undefined ? { title: payload.title?.trim() || null } : {}),
        ...(payload.minAmount !== undefined
          ? { minAmount: new Prisma.Decimal(payload.minAmount.toFixed(2)) }
          : {}),
        ...(payload.bonusPercent !== undefined
          ? { bonusPercent: new Prisma.Decimal(payload.bonusPercent.toFixed(2)) }
          : {}),
        ...(payload.badgeText !== undefined
          ? { badgeText: payload.badgeText?.trim() || null }
          : {}),
        ...(payload.isFeatured !== undefined
          ? { isFeatured: Boolean(payload.isFeatured) }
          : {}),
        ...(payload.isActive !== undefined
          ? { isActive: Boolean(payload.isActive) }
          : {}),
        ...(payload.sortOrder !== undefined ? { sortOrder: payload.sortOrder } : {}),
      },
    });
    return serializeTier(updated);
  }

  static async deleteTier(id: number) {
    const existing = await prisma.rechargeBonusTier.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "TIER_NOT_FOUND", "Recharge bonus tier not found.");
    }
    await prisma.rechargeBonusTier.delete({ where: { id } });
    return { deleted: true };
  }
}
