import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";
import { WalletService } from "../wallet/wallet.service.js";
import { emitToUser } from "../../socket/socket.server.js";

function getMonthRange(year: number, month: number): { start: Date; end: Date } {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  return { start, end };
}

export class TargetsService {
  static async upsertGlobalTarget(
    adminId: number,
    input: {
      id?: number;
      title: string;
      periodYear: number;
      periodMonth: number;
      targetMinutes: number;
      prizeAmount: number;
      isActive?: boolean;
      notes?: string;
    },
  ) {
    if (!input.title || input.title.trim().length < 2) {
      throw new AppError(400, "INVALID_TITLE", "Target title is required.");
    }
    if (input.periodMonth < 1 || input.periodMonth > 12) {
      throw new AppError(400, "INVALID_MONTH", "Month must be between 1 and 12.");
    }
    if (input.targetMinutes <= 0 || input.prizeAmount <= 0) {
      throw new AppError(
        400,
        "INVALID_TARGET_VALUES",
        "Target minutes and prize amount must be positive.",
      );
    }

    const record = input.id
      ? await prisma.globalTarget.update({
          where: { id: input.id },
          data: {
            title: input.title.trim(),
            periodYear: input.periodYear,
            periodMonth: input.periodMonth,
            targetMinutes: input.targetMinutes,
            prizeAmount: new Prisma.Decimal(input.prizeAmount.toFixed(2)),
            isActive: input.isActive ?? true,
            notes: input.notes ?? null,
          },
        })
      : await prisma.globalTarget.create({
          data: {
            title: input.title.trim(),
            periodYear: input.periodYear,
            periodMonth: input.periodMonth,
            targetMinutes: input.targetMinutes,
            prizeAmount: new Prisma.Decimal(input.prizeAmount.toFixed(2)),
            isActive: input.isActive ?? true,
            notes: input.notes ?? null,
          },
        });

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: input.id ? "TARGET_UPDATED" : "TARGET_CREATED",
        entityType: "global_target",
        entityId: String(record.id),
        afterState: {
          title: record.title,
          periodYear: record.periodYear,
          periodMonth: record.periodMonth,
          targetMinutes: record.targetMinutes,
          prizeAmount: record.prizeAmount.toFixed(2),
        },
      },
    });

    return {
      id: record.id,
      title: record.title,
      periodYear: record.periodYear,
      periodMonth: record.periodMonth,
      targetMinutes: record.targetMinutes,
      prizeAmount: record.prizeAmount.toFixed(2),
      isActive: record.isActive,
      notes: record.notes,
    };
  }

  static async deleteTarget(id: number) {
    const existing = await prisma.globalTarget.findUnique({
      where: { id },
      include: { _count: { select: { awards: true } } },
    });
    if (!existing) {
      throw new AppError(404, "TARGET_NOT_FOUND", "Target not found.");
    }
    if (existing._count.awards > 0) {
      throw new AppError(
        400,
        "TARGET_ALREADY_AWARDED",
        "Cannot delete a target that has already awarded prizes.",
      );
    }

    await prisma.globalTarget.delete({ where: { id } });
    return { deleted: true, id };
  }

  static async getMyTarget(userId: number, year?: number, month?: number) {
    const now = new Date();
    const y = year || now.getUTCFullYear();
    const m = month || now.getUTCMonth() + 1;
    const { start, end } = getMonthRange(y, m);

    const targets = await prisma.globalTarget.findMany({
      where: { periodYear: y, periodMonth: m, isActive: true },
      orderBy: { targetMinutes: "asc" },
    });

    if (!targets.length) return null;

    const [minutesAgg, myAwards] = await Promise.all([
      prisma.callHistory.aggregate({
        where: {
          receiverId: userId,
          status: "finalized",
          endTime: { gte: start, lt: end },
        },
        _sum: { billedMinutes: true },
      }),
      prisma.femaleTargetAward.findMany({
        where: {
          userId,
          target: { periodYear: y, periodMonth: m },
        },
      }),
    ]);

    const achievedMinutes = minutesAgg._sum.billedMinutes ?? 0;
    const awardMap = new Map(
      myAwards.map((a) => [
        a.targetId,
        {
          prizeAmount: a.prizeAmount.toFixed(2),
          awardedAt: a.awardedAt,
        },
      ]),
    );

    const mappedTiers = targets.map((t) => {
      const award = awardMap.get(t.id) ?? null;
      return {
        id: t.id,
        title: t.title,
        targetMinutes: t.targetMinutes,
        prizeAmount: t.prizeAmount.toFixed(2),
        notes: t.notes,
        isComplete: achievedMinutes >= t.targetMinutes,
        progressPercent: Math.min(
          100,
          Math.round((achievedMinutes / Math.max(t.targetMinutes, 1)) * 100),
        ),
        awarded: award,
      };
    });

    const activeTier =
      mappedTiers.find((t) => !t.isComplete) ??
      mappedTiers[mappedTiers.length - 1];

    return {
      id: activeTier.id,
      title: activeTier.title,
      periodYear: y,
      periodMonth: m,
      achievedMinutes,
      targetMinutes: activeTier.targetMinutes,
      prizeAmount: activeTier.prizeAmount,
      notes: activeTier.notes,
      isComplete: activeTier.isComplete,
      progressPercent: activeTier.progressPercent,
      awarded: activeTier.awarded,
      tiers: mappedTiers,
    };
  }

  static async evaluateUserCurrentMonthTargets(userId: number): Promise<void> {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    await this.awardUserForPeriod(userId, year, month);
  }

  static async awardUserForPeriod(
    userId: number,
    year: number,
    month: number,
  ): Promise<number> {
    const { start, end } = getMonthRange(year, month);
    const targets = await prisma.globalTarget.findMany({
      where: { periodYear: year, periodMonth: month, isActive: true },
    });
    if (targets.length === 0) return 0;

    const agg = await prisma.callHistory.aggregate({
      where: {
        receiverId: userId,
        status: "finalized",
        startTime: { gte: start, lt: end },
      },
      _sum: { billedMinutes: true },
    });
    const achievedMinutes = agg._sum.billedMinutes ?? 0;
    let awardedCount = 0;

    for (const target of targets) {
      if (achievedMinutes < target.targetMinutes) continue;

      const already = await prisma.femaleTargetAward.findUnique({
        where: { targetId_userId: { targetId: target.id, userId } },
      });
      if (already) continue;

      await prisma.$transaction(async (tx) => {
        const check = await tx.femaleTargetAward.findUnique({
          where: { targetId_userId: { targetId: target.id, userId } },
        });
        if (check) return;

        await tx.femaleTargetAward.create({
          data: {
            targetId: target.id,
            userId,
            achievedMinutes,
            prizeAmount: target.prizeAmount,
          },
        });

        await WalletService.mutateBalance(tx, {
          userId,
          type: "admin_adjustment",
          direction: "credit",
          amount: Number(target.prizeAmount),
          referenceType: "monthly_target",
          referenceId: target.id,
          idempotencyKey: `target_award:${target.id}:user:${userId}`,
          metadata: {
            reason: "monthly_target_prize",
            targetTitle: target.title,
            periodYear: year,
            periodMonth: month,
            achievedMinutes,
          },
        });
      });

      awardedCount++;
      emitToUser(userId, "target:awarded", {
        targetId: target.id,
        title: target.title,
        prizeAmount: target.prizeAmount.toFixed(2),
        achievedMinutes,
      });
    }

    return awardedCount;
  }

  static async awardCompletedTargets(year: number, month: number) {
    const { start, end } = getMonthRange(year, month);
    const targets = await prisma.globalTarget.findMany({
      where: { periodYear: year, periodMonth: month, isActive: true },
    });
    if (targets.length === 0) {
      return { year, month, awardedCount: 0 };
    }

    const grouped = await prisma.callHistory.groupBy({
      by: ["receiverId"],
      where: {
        status: "finalized",
        startTime: { gte: start, lt: end },
      },
      _sum: { billedMinutes: true },
    });

    let totalAwarded = 0;
    for (const row of grouped) {
      const count = await this.awardUserForPeriod(row.receiverId, year, month);
      totalAwarded += count;
    }

    return { year, month, awardedCount: totalAwarded };
  }

  static async listByPeriod(
    year: number,
    month: number,
    filters?: { search?: string; status?: string },
  ) {
    const { start, end } = getMonthRange(year, month);

    const [targets, females, callGroups, awards] = await Promise.all([
      prisma.globalTarget.findMany({
        where: { periodYear: year, periodMonth: month },
        orderBy: { targetMinutes: "asc" },
      }),
      prisma.user.findMany({
        where: {
          gender: "female",
          deletedAt: null,
          ...(filters?.search?.trim()
            ? {
                OR: [
                  { nickname: { contains: filters.search.trim() } },
                  { publicId: { contains: filters.search.trim() } },
                  { phone: { contains: filters.search.trim() } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          publicId: true,
          nickname: true,
          phone: true,
          avatarUrl: true,
          isOnline: true,
        },
        orderBy: { id: "desc" },
      }),
      prisma.callHistory.groupBy({
        by: ["receiverId"],
        where: {
          status: "finalized",
          startTime: { gte: start, lt: end },
        },
        _sum: { billedMinutes: true },
      }),
      prisma.femaleTargetAward.findMany({
        where: { target: { periodYear: year, periodMonth: month } },
      }),
    ]);

    const minutesByUser = new Map<number, number>(
      callGroups.map((g) => [g.receiverId, g._sum.billedMinutes ?? 0]),
    );

    const awardsByUser = new Map<number, typeof awards>();
    for (const a of awards) {
      const list = awardsByUser.get(a.userId) ?? [];
      list.push(a);
      awardsByUser.set(a.userId, list);
    }

    const totalPrizePool = targets
      .filter((t) => t.isActive)
      .reduce((acc, t) => acc + Number(t.prizeAmount), 0);
    const totalAwardedAmount = awards.reduce(
      (acc, a) => acc + Number(a.prizeAmount),
      0,
    );

    let participants = females
      .map((f) => {
        const achievedMinutes = minutesByUser.get(f.id) ?? 0;
        const userAwards = awardsByUser.get(f.id) ?? [];
        const highestTarget = targets[targets.length - 1];
        const progressPct = highestTarget
          ? Math.min(
              100,
              Math.round(
                (achievedMinutes / Math.max(highestTarget.targetMinutes, 1)) * 100,
              ),
            )
          : 0;
        return {
          userId: f.id,
          publicId: f.publicId,
          nickname: f.nickname,
          phone: f.phone,
          avatarUrl: f.avatarUrl,
          isOnline: f.isOnline,
          achievedMinutes,
          progressPct,
          awardsCount: userAwards.length,
          totalPrizeWon: userAwards
            .reduce((s, a) => s + Number(a.prizeAmount), 0)
            .toFixed(2),
          awardedTargetIds: userAwards.map((a) => a.targetId),
        };
      })
      .sort((a, b) => b.achievedMinutes - a.achievedMinutes);

    if (filters?.status === "awarded") {
      participants = participants.filter((p) => p.awardsCount > 0);
    } else if (filters?.status === "in_progress") {
      participants = participants.filter(
        (p) => p.achievedMinutes > 0 && p.awardsCount === 0,
      );
    } else if (filters?.status === "zero") {
      participants = participants.filter((p) => p.achievedMinutes === 0);
    }

    return {
      periodYear: year,
      periodMonth: month,
      targets: targets.map((t) => ({
        id: t.id,
        title: t.title,
        periodYear: t.periodYear,
        periodMonth: t.periodMonth,
        targetMinutes: t.targetMinutes,
        prizeAmount: t.prizeAmount.toFixed(2),
        isActive: t.isActive,
        notes: t.notes,
        awardsCount: awards.filter((a) => a.targetId === t.id).length,
      })),
      participants,
      stats: {
        totalTargets: targets.length,
        activeTargets: targets.filter((t) => t.isActive).length,
        totalPrizePool: totalPrizePool.toFixed(2),
        totalAwardsGranted: awards.length,
        totalAwardedAmount: totalAwardedAmount.toFixed(2),
        activeParticipants: participants.filter((p) => p.achievedMinutes > 0)
          .length,
      },
    };
  }
}
