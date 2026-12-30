import {
  Prisma,
  type AccountState,
  type CallHistoryStatus,
  type Gender,
  type RechargeStatus,
  type VerificationStatus,
  type WalletDirection,
  type WalletTxnType,
  type WithdrawalStatus,
} from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";
import { WalletService } from "../wallet/wallet.service.js";

export interface DateRangeFilter {
  fromDate?: string;
  toDate?: string;
}

function buildDateFilter(range?: DateRangeFilter): Prisma.DateTimeFilter | undefined {
  if (!range?.fromDate && !range?.toDate) return undefined;
  const filter: Prisma.DateTimeFilter = {};
  if (range.fromDate) {
    const d = new Date(range.fromDate);
    if (!Number.isNaN(d.getTime())) filter.gte = d;
  }
  if (range.toDate) {
    const d = new Date(range.toDate);
    if (!Number.isNaN(d.getTime())) {
      // Include full end day if date-only string (YYYY-MM-DD)
      if (/^\d{4}-\d{2}-\d{2}$/.test(range.toDate)) {
        d.setUTCHours(23, 59, 59, 999);
      }
      filter.lte = d;
    }
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export class AdminService {
  static async getDashboardOverview() {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      totalUsers,
      maleUsers,
      femaleUsers,
      onlineCompanions,
      suspendedUsers,
      newUsersToday,
      activeLiveCalls,
      pendingKycCount,
      pendingWithdrawalsAgg,
      paidWithdrawalsAgg,
      callsAgg,
      callsTodayAgg,
      rechargesSuccessAgg,
      rechargesTodayAgg,
      flaggedReviewsCount,
      activePromotions,
      activeRechargeTiers,
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { gender: "male", deletedAt: null } }),
      prisma.user.count({ where: { gender: "female", deletedAt: null } }),
      prisma.user.count({
        where: { gender: "female", isOnline: true, deletedAt: null },
      }),
      prisma.user.count({
        where: { accountState: "suspended", deletedAt: null },
      }),
      prisma.user.count({
        where: { createdAt: { gte: startOfToday }, deletedAt: null },
      }),
      prisma.callSession.count({
        where: { status: { in: ["initiated", "ringing", "accepted"] } },
      }),
      prisma.verificationSubmission.count({ where: { status: "pending" } }),
      prisma.withdrawal.aggregate({
        where: { status: "pending" },
        _count: { id: true },
        _sum: { requestedAmount: true },
      }),
      prisma.withdrawal.aggregate({
        where: { status: "paid" },
        _count: { id: true },
        _sum: { netAmount: true },
      }),
      prisma.callHistory.aggregate({
        _count: { id: true },
        _sum: { billedMinutes: true, platformMargin: true, amountDeducted: true },
      }),
      prisma.callHistory.aggregate({
        where: { startTime: { gte: startOfToday } },
        _count: { id: true },
        _sum: { platformMargin: true, billedMinutes: true },
      }),
      prisma.recharge.aggregate({
        where: { status: "success" },
        _sum: { baseAmount: true, totalAmount: true },
      }),
      prisma.recharge.aggregate({
        where: { status: "success", createdAt: { gte: startOfToday } },
        _count: { id: true },
        _sum: { baseAmount: true },
      }),
      prisma.ratingReview.count({
        where: { OR: [{ rating: { lte: 2 } }, { isFlagged: true }] },
      }),
      prisma.walletPromotion.count({ where: { isActive: true } }),
      prisma.rechargeBonusTier.count({ where: { isActive: true } }),
    ]);

    return {
      totalUsers,
      maleUsers,
      femaleUsers,
      onlineCompanions,
      suspendedUsers,
      newUsersToday,
      activeLiveCalls,
      pendingKycCount,
      pendingWithdrawalCount: pendingWithdrawalsAgg._count.id,
      pendingWithdrawalAmount: Number(
        pendingWithdrawalsAgg._sum.requestedAmount ?? 0,
      ).toFixed(2),
      totalPaidWithdrawals: Number(
        paidWithdrawalsAgg._sum.netAmount ?? 0,
      ).toFixed(2),
      paidWithdrawalCount: paidWithdrawalsAgg._count.id,
      totalPlatformMargin: Number(callsAgg._sum.platformMargin ?? 0).toFixed(2),
      totalCalls: callsAgg._count.id,
      totalBilledMinutes: callsAgg._sum.billedMinutes ?? 0,
      callsToday: callsTodayAgg._count.id,
      revenueToday: Number(callsTodayAgg._sum.platformMargin ?? 0).toFixed(2),
      totalGrossRecharged: Number(
        rechargesSuccessAgg._sum.baseAmount ?? 0,
      ).toFixed(2),
      rechargesToday: Number(rechargesTodayAgg._sum.baseAmount ?? 0).toFixed(2),
      rechargesTodayCount: rechargesTodayAgg._count.id,
      flaggedReviewsCount,
      activePromotions,
      activeRechargeTiers,
    };
  }

  static async listUsers(params: {
    search?: string;
    gender?: string;
    status?: string;
    categoryTag?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const baseGenderWhere: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(params.gender && params.gender !== "all"
        ? { gender: params.gender as Gender }
        : {}),
    };

    const where: Prisma.UserWhereInput = { ...baseGenderWhere };

    if (params.status && params.status !== "all") {
      if (params.status === "online") where.isOnline = true;
      else if (params.status === "suspended") where.accountState = "suspended";
      else if (params.status === "active") where.accountState = "active";
      else if (params.status === "approved_kyc") where.verificationStatus = "approved";
      else if (params.status === "pending_kyc") where.verificationStatus = "pending";
      else if (params.status === "rejected_kyc") where.verificationStatus = "rejected";
    }

    if (params.categoryTag && params.categoryTag !== "all") {
      where.categoryTag = params.categoryTag;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { phone: { contains: q } },
        { nickname: { contains: q } },
        { realName: { contains: q } },
        { publicId: { contains: q } },
        { uuid: { contains: q } },
      ];
    }

    const [
      rows,
      total,
      totalInGender,
      onlineCount,
      suspendedCount,
      approvedKycCount,
      pendingKycCount,
      walletAgg,
    ] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { id: "desc" },
        take,
        skip,
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: baseGenderWhere }),
      prisma.user.count({ where: { ...baseGenderWhere, isOnline: true } }),
      prisma.user.count({
        where: { ...baseGenderWhere, accountState: "suspended" },
      }),
      prisma.user.count({
        where: { ...baseGenderWhere, verificationStatus: "approved" },
      }),
      prisma.user.count({
        where: { ...baseGenderWhere, verificationStatus: "pending" },
      }),
      prisma.user.aggregate({
        where: baseGenderWhere,
        _sum: { walletBalance: true },
      }),
    ]);

    const users = rows.map((u) => ({
      id: u.id,
      uuid: u.uuid,
      public_id: u.publicId,
      phone: u.phone,
      nickname: u.nickname,
      real_name: u.realName,
      gender: u.gender,
      birth_year: u.birthYear,
      primary_language: u.primaryLanguage,
      category_tag: u.categoryTag,
      avatar_url: u.avatarUrl,
      onboarding_status: u.verificationStatus,
      is_suspended: u.accountState === "suspended" ? 1 : 0,
      suspension_reason: u.suspensionReason,
      is_online: u.isOnline,
      wallet_balance_inr: u.walletBalance.toFixed(2),
      created_at: u.createdAt,
      updated_at: u.updatedAt,
    }));

    return {
      users,
      total,
      limit: take,
      offset: skip,
      stats: {
        total: totalInGender,
        active: totalInGender - suspendedCount,
        online: onlineCount,
        suspended: suspendedCount,
        approvedKyc: approvedKycCount,
        pendingKyc: pendingKycCount,
        totalWalletBalance: Number(walletAgg._sum.walletBalance ?? 0).toFixed(2),
      },
    };
  }

  static async setUserSuspension(
    adminId: number,
    userId: number,
    suspend: boolean,
    reason?: string,
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    const nextState: AccountState = suspend ? "suspended" : "active";

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          accountState: nextState,
          isOnline: suspend ? false : user.isOnline,
          suspensionReason: suspend ? reason?.trim() || "Suspended by admin" : null,
          suspendedBy: suspend ? adminId : null,
          suspendedAt: suspend ? new Date() : null,
        },
      });

      if (suspend) {
        await tx.authRefreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: suspend ? "USER_SUSPENDED" : "USER_UNSUSPENDED",
          entityType: "user",
          entityId: String(userId),
          beforeState: { accountState: user.accountState },
          afterState: { accountState: nextState, reason: reason?.trim() || null },
        },
      });
    });

    return {
      userId,
      accountState: nextState,
      isSuspended: suspend,
    };
  }

  static async setUserCategory(
    adminId: number,
    userId: number,
    categoryTag: string | null,
  ) {
    const allowed = [
      "star",
      "relationship",
      "marriage",
      "confidence",
      "friendly",
      null,
    ];
    if (!allowed.includes(categoryTag)) {
      throw new AppError(400, "INVALID_CATEGORY", "Invalid category.");
    }

    await prisma.user.update({
      where: { id: userId },
      data: { categoryTag },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: "USER_CATEGORY_UPDATED",
        entityType: "user",
        entityId: String(userId),
        afterState: { categoryTag },
      },
    });

    return { userId, categoryTag };
  }

  static async hardDeleteUser(adminId: number, userId: number) {
    if (!Number.isFinite(userId)) {
      throw new AppError(400, "INVALID_ID", "Invalid user id.");
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true, uuid: true },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    const SENTINEL_USER_ID = 1;
    if (userId === SENTINEL_USER_ID) {
      throw new AppError(
        400,
        "CANNOT_DELETE_SYSTEM_USER",
        "System sentinel user cannot be hard-deleted.",
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.walletTransaction.updateMany({
        where: { userId },
        data: { userId: SENTINEL_USER_ID },
      });

      await tx.callHistory.updateMany({
        where: { callerId: userId },
        data: { callerId: SENTINEL_USER_ID },
      });
      await tx.callHistory.updateMany({
        where: { receiverId: userId },
        data: { receiverId: SENTINEL_USER_ID },
      });

      await tx.ratingReview.updateMany({
        where: { raterId: userId },
        data: { raterId: SENTINEL_USER_ID },
      });
      await tx.ratingReview.updateMany({
        where: { rateeId: userId },
        data: { rateeId: SENTINEL_USER_ID },
      });

      await tx.withdrawal.updateMany({
        where: { userId, status: "pending" },
        data: {
          status: "rejected",
          processedAt: new Date(),
          adminNote: "Auto-cancelled: account hard-deleted",
        },
      });
      await tx.withdrawal.updateMany({
        where: { userId },
        data: { userId: SENTINEL_USER_ID },
      });

      await tx.recharge.updateMany({
        where: { userId },
        data: { userId: SENTINEL_USER_ID },
      });

      await tx.walletPromotionGrant.deleteMany({ where: { userId } });

      await tx.userNotification.deleteMany({
        where: { OR: [{ recipientId: userId }, { senderId: userId }] },
      });

      const userSessions = await tx.callSession.findMany({
        where: { OR: [{ callerId: userId }, { receiverId: userId }] },
        select: { id: true },
      });
      const sessionIds = userSessions.map((s) => s.id);

      await tx.callBroadcastTarget.deleteMany({
        where: {
          OR: [
            { receiverId: userId },
            ...(sessionIds.length > 0 ? [{ sessionId: { in: sessionIds } }] : []),
          ],
        },
      });

      // Only delete sessions that do not have call_history FK pointing to them
      const sessionsWithHistory = await tx.callHistory.findMany({
        where: { sessionId: { in: sessionIds } },
        select: { sessionId: true },
      });
      const protectedSet = new Set(sessionsWithHistory.map((h) => h.sessionId));
      const deletableSessionIds = sessionIds.filter((id) => !protectedSet.has(id));

      if (deletableSessionIds.length > 0) {
        await tx.callSession.deleteMany({
          where: { id: { in: deletableSessionIds } },
        });
      }
      if (protectedSet.size > 0) {
        const protectedIds = Array.from(protectedSet);
        await tx.callSession.updateMany({
          where: { id: { in: protectedIds }, callerId: userId },
          data: { callerId: SENTINEL_USER_ID },
        });
        await tx.callSession.updateMany({
          where: { id: { in: protectedIds }, receiverId: userId },
          data: { receiverId: SENTINEL_USER_ID },
        });
      }

      await tx.user.delete({ where: { id: userId } });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "USER_HARD_DELETE",
          entityType: "user",
          entityId: String(userId),
          beforeState: { phone: user.phone, uuid: user.uuid },
          afterState: { deleted: true },
        },
      });
    });

    return { deleted: true };
  }

  static async listCalls(params: {
    search?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 20, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.CallHistoryWhereInput = {};
    if (params.status && params.status !== "all") {
      where.status = params.status as CallHistoryStatus;
    }

    const startTime = buildDateFilter(params);
    if (startTime) where.startTime = startTime;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { uuid: { contains: q } },
        { caller: { nickname: { contains: q } } },
        { caller: { phone: { contains: q } } },
        { receiver: { nickname: { contains: q } } },
        { receiver: { phone: { contains: q } } },
      ];
    }

    const [rows, total, agg, activeLiveCalls] = await Promise.all([
      prisma.callHistory.findMany({
        where,
        include: {
          caller: { select: { nickname: true, phone: true, publicId: true } },
          receiver: { select: { nickname: true, phone: true, publicId: true } },
        },
        orderBy: { startTime: "desc" },
        take,
        skip,
      }),
      prisma.callHistory.count({ where }),
      prisma.callHistory.aggregate({
        where,
        _sum: {
          billedMinutes: true,
          amountDeducted: true,
          amountEarned: true,
          platformMargin: true,
        },
      }),
      prisma.callSession.count({
        where: { status: { in: ["initiated", "ringing", "accepted"] } },
      }),
    ]);

    return {
      calls: rows.map((c) => ({
        id: c.id,
        uuid: c.uuid,
        session_id: c.sessionId,
        caller_id: c.callerId,
        receiver_id: c.receiverId,
        caller_nickname: c.caller.nickname,
        caller_phone: c.caller.phone,
        receiver_nickname: c.receiver.nickname,
        receiver_phone: c.receiver.phone,
        start_time: c.startTime,
        end_time: c.endTime,
        duration_seconds: c.durationSeconds,
        billed_minutes: c.billedMinutes,
        amount_deducted: c.amountDeducted.toFixed(2),
        amount_earned: c.amountEarned.toFixed(2),
        platform_margin: c.platformMargin.toFixed(2),
        status: c.status,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalCalls: total,
        activeLiveCalls,
        totalBilledMinutes: agg._sum.billedMinutes ?? 0,
        totalCallerDeducted: Number(agg._sum.amountDeducted ?? 0).toFixed(2),
        totalCompanionEarned: Number(agg._sum.amountEarned ?? 0).toFixed(2),
        totalPlatformMargin: Number(agg._sum.platformMargin ?? 0).toFixed(2),
      },
    };
  }

  static async listRecharges(params: {
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 20, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.RechargeWhereInput = {};
    if (params.status && params.status !== "all") {
      where.status = params.status as RechargeStatus;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { uuid: { contains: q } },
        { pgTxnId: { contains: q } },
        { user: { phone: { contains: q } } },
        { user: { nickname: { contains: q } } },
        { user: { publicId: { contains: q } } },
      ];
    }

    const [rows, total, successAgg, pendingCount, failedCount] =
      await Promise.all([
        prisma.recharge.findMany({
          where,
          include: {
            user: { select: { nickname: true, phone: true, publicId: true } },
          },
          orderBy: { createdAt: "desc" },
          take,
          skip,
        }),
        prisma.recharge.count({ where }),
        prisma.recharge.aggregate({
          where: { ...where, status: "success" },
          _count: { id: true },
          _sum: { baseAmount: true, taxAmount: true, totalAmount: true },
        }),
        prisma.recharge.count({ where: { ...where, status: "pending" } }),
        prisma.recharge.count({
          where: { ...where, status: { in: ["failed", "user_cancelled"] } },
        }),
      ]);

    return {
      orders: rows.map((r) => ({
        id: r.id,
        uuid: r.uuid,
        user_id: r.userId,
        user_nickname: r.user.nickname,
        user_phone: r.user.phone,
        base_amount: r.baseAmount.toFixed(2),
        tax_amount: r.taxAmount.toFixed(2),
        total_amount: r.totalAmount.toFixed(2),
        currency: r.currency,
        status: r.status,
        pg_provider: r.pgProvider,
        pg_txn_id: r.pgTxnId,
        pg_status: r.pgStatus,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalOrders: total,
        successCount: successAgg._count.id,
        pendingCount,
        failedCount,
        totalGrossBase: Number(successAgg._sum.baseAmount ?? 0).toFixed(2),
        totalTaxCollected: Number(successAgg._sum.taxAmount ?? 0).toFixed(2),
        totalPayable: Number(successAgg._sum.totalAmount ?? 0).toFixed(2),
      },
    };
  }

  static async listLedger(params: {
    type?: string;
    direction?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.WalletTransactionWhereInput = {};
    if (params.type && params.type !== "all") {
      where.type = params.type as WalletTxnType;
    }
    if (params.direction && params.direction !== "all") {
      where.direction = params.direction as WalletDirection;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { uuid: { contains: q } },
        { referenceType: { contains: q } },
        { user: { phone: { contains: q } } },
        { user: { nickname: { contains: q } } },
        { user: { publicId: { contains: q } } },
      ];
    }

    const [rows, total, creditAgg, debitAgg] = await Promise.all([
      prisma.walletTransaction.findMany({
        where,
        include: {
          user: { select: { nickname: true, phone: true, publicId: true } },
        },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.walletTransaction.count({ where }),
      prisma.walletTransaction.aggregate({
        where: { ...where, direction: "credit" },
        _count: { id: true },
        _sum: { amount: true },
      }),
      prisma.walletTransaction.aggregate({
        where: { ...where, direction: "debit" },
        _count: { id: true },
        _sum: { amount: true },
      }),
    ]);

    const totalCredits = Number(creditAgg._sum.amount ?? 0);
    const totalDebits = Number(debitAgg._sum.amount ?? 0);

    return {
      transactions: rows.map((wt) => ({
        id: wt.id,
        uuid: wt.uuid,
        user_id: wt.userId,
        type: wt.type,
        direction: wt.direction,
        amount: wt.amount.toFixed(2),
        balance_before: wt.balanceBefore.toFixed(2),
        balance_after: wt.balanceAfter.toFixed(2),
        reference_type: wt.referenceType,
        reference_id: wt.referenceId,
        metadata: wt.metadata,
        created_at: wt.createdAt,
        user_nickname: wt.user.nickname,
        user_phone: wt.user.phone,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalEntries: total,
        creditCount: creditAgg._count.id,
        debitCount: debitAgg._count.id,
        totalCredits: totalCredits.toFixed(2),
        totalDebits: totalDebits.toFixed(2),
        netFlow: (totalCredits - totalDebits).toFixed(2),
      },
    };
  }

  static async manualLedgerAdjust(
    adminId: number,
    payload: {
      userId: number;
      amount: number;
      direction: "credit" | "debit";
      reason: string;
    },
  ) {
    const adjustmentUuid = uuidv4();

    await prisma.$transaction(async (tx) => {
      await WalletService.mutateBalance(tx, {
        userId: payload.userId,
        type: "admin_adjustment",
        direction: payload.direction,
        amount: payload.amount,
        referenceType: "admin_adjustment",
        referenceId: adminId,
        idempotencyKey: `adj:${adjustmentUuid}`,
        metadata: {
          adjusted_by_admin: adminId,
          reason: payload.reason.trim(),
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "WALLET_MANUAL_ADJUSTMENT",
          entityType: "user",
          entityId: String(payload.userId),
          afterState: {
            amount: payload.amount,
            direction: payload.direction,
            reason: payload.reason.trim(),
            uuid: adjustmentUuid,
          },
        },
      });
    });

    return { status: "applied", uuid: adjustmentUuid };
  }

  static async listVerifications(params: {
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);
    const effectiveStatus = params.status || "pending";

    const where: Prisma.VerificationSubmissionWhereInput = {};
    if (effectiveStatus !== "all") {
      where.status = effectiveStatus as VerificationStatus;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { uuid: { contains: q } },
        { user: { nickname: { contains: q } } },
        { user: { phone: { contains: q } } },
        { user: { publicId: { contains: q } } },
      ];
    }

    const [rows, total, pendingCount, approvedCount, rejectedCount] =
      await Promise.all([
        prisma.verificationSubmission.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                uuid: true,
                publicId: true,
                nickname: true,
                realName: true,
                phone: true,
                primaryLanguage: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take,
          skip,
        }),
        prisma.verificationSubmission.count({ where }),
        prisma.verificationSubmission.count({ where: { status: "pending" } }),
        prisma.verificationSubmission.count({ where: { status: "approved" } }),
        prisma.verificationSubmission.count({ where: { status: "rejected" } }),
      ]);

    return {
      submissions: rows.map((v) => ({
        id: v.id,
        uuid: v.uuid,
        user_id: v.userId,
        user_nickname: v.user.nickname,
        user_real_name: v.user.realName,
        user_phone: v.user.phone,
        user_public_id: v.user.publicId,
        primary_language: v.user.primaryLanguage,
        voice_url: v.voiceUrl,
        voice_duration_sec: v.voiceDurationSec,
        voice_mime: v.voiceMime,
        voice_size_bytes: v.voiceSizeBytes,
        status: v.status,
        rejection_reason_code: v.rejectionReasonCode,
        rejection_reason_note: v.rejectionReasonNote,
        reviewed_at: v.reviewedAt,
        created_at: v.createdAt,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
        totalCount: pendingCount + approvedCount + rejectedCount,
      },
    };
  }

  static async listWithdrawals(params: {
    status?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);
    const effectiveStatus = params.status || "pending";

    const where: Prisma.WithdrawalWhereInput = {};
    if (effectiveStatus !== "all") {
      where.status = effectiveStatus as WithdrawalStatus;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { uuid: { contains: q } },
        { payoutUpiId: { contains: q } },
        { user: { nickname: { contains: q } } },
        { user: { phone: { contains: q } } },
        { user: { publicId: { contains: q } } },
      ];
    }

    const [rows, total, pendingAgg, paidAgg, rejectedCount, totalRequests] =
      await Promise.all([
        prisma.withdrawal.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                publicId: true,
                nickname: true,
                phone: true,
                walletBalance: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take,
          skip,
        }),
        prisma.withdrawal.count({ where }),
        prisma.withdrawal.aggregate({
          where: { status: "pending" },
          _count: { id: true },
          _sum: { requestedAmount: true },
        }),
        prisma.withdrawal.aggregate({
          where: { status: "paid" },
          _count: { id: true },
          _sum: { netAmount: true },
        }),
        prisma.withdrawal.count({ where: { status: "rejected" } }),
        prisma.withdrawal.count(),
      ]);

    return {
      withdrawals: rows.map((w) => ({
        id: w.id,
        uuid: w.uuid,
        user_id: w.userId,
        user_nickname: w.user.nickname,
        user_phone: w.user.phone,
        user_public_id: w.user.publicId,
        requested_amount: w.requestedAmount.toFixed(2),
        tax_amount: w.taxAmount.toFixed(2),
        net_amount: w.netAmount.toFixed(2),
        payout_method: w.payoutMethod,
        payout_upi_id: w.payoutUpiId,
        status: w.status,
        admin_note: w.adminNote,
        processed_at: w.processedAt,
        created_at: w.createdAt,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        pendingCount: pendingAgg._count.id,
        pendingAmount: Number(pendingAgg._sum.requestedAmount ?? 0).toFixed(2),
        paidCount: paidAgg._count.id,
        paidAmount: Number(paidAgg._sum.netAmount ?? 0).toFixed(2),
        rejectedCount,
        totalRequests,
      },
    };
  }

  static async listFlaggedReviews(params: {
    search?: string;
    rating?: string;
    flaggedOnly?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.RatingReviewWhereInput =
      params.flaggedOnly === "all"
        ? {}
        : { OR: [{ rating: { lte: 2 } }, { isFlagged: true }] };

    if (params.rating && params.rating !== "all") {
      const rNum = parseInt(params.rating, 10);
      if (!Number.isNaN(rNum)) {
        where.rating = rNum;
      }
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.AND = [
        {
          OR: [
            { review: { contains: q } },
            { flaggedReason: { contains: q } },
            { rater: { nickname: { contains: q } } },
            { rater: { phone: { contains: q } } },
            { ratee: { nickname: { contains: q } } },
            { ratee: { phone: { contains: q } } },
          ],
        },
      ];
    }

    const [rows, total, oneStar, twoStar, totalFlagged, avgAgg] =
      await Promise.all([
        prisma.ratingReview.findMany({
          where,
          include: {
            rater: { select: { nickname: true, phone: true } },
            ratee: { select: { nickname: true, phone: true } },
          },
          orderBy: { createdAt: "desc" },
          take,
          skip,
        }),
        prisma.ratingReview.count({ where }),
        prisma.ratingReview.count({ where: { rating: 1 } }),
        prisma.ratingReview.count({ where: { rating: 2 } }),
        prisma.ratingReview.count({
          where: { OR: [{ rating: { lte: 2 } }, { isFlagged: true }] },
        }),
        prisma.ratingReview.aggregate({
          _avg: { rating: true },
          _count: { id: true },
        }),
      ]);

    return {
      reviews: rows.map((rr) => ({
        id: rr.id,
        call_id: rr.callId,
        rating: rr.rating,
        comment: rr.review,
        flagged_reason: rr.flaggedReason,
        is_flagged: rr.isFlagged ? 1 : 0,
        created_at: rr.createdAt,
        rater_id: rr.raterId,
        caller_name: rr.rater.nickname,
        caller_phone: rr.rater.phone,
        ratee_id: rr.rateeId,
        companion_name: rr.ratee.nickname,
        companion_phone: rr.ratee.phone,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalFlagged,
        oneStarCount: oneStar,
        twoStarCount: twoStar,
        averageRating: Number(avgAgg._avg.rating ?? 0).toFixed(2),
        totalReviews: avgAgg._count.id,
      },
    };
  }

  static async listPromotions(params: {
    search?: string;
    status?: string;
    targetGender?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 25, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.WalletPromotionWhereInput = {};
    if (params.status === "active") where.isActive = true;
    else if (params.status === "inactive") where.isActive = false;

    if (params.targetGender && params.targetGender !== "all") {
      where.targetGender = params.targetGender;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { code: { contains: q } },
        { name: { contains: q } },
        { type: { contains: q } },
      ];
    }

    const [rows, total, allPromos] = await Promise.all([
      prisma.walletPromotion.findMany({
        where,
        include: { _count: { select: { grants: true } } },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.walletPromotion.count({ where }),
      prisma.walletPromotion.findMany({
        include: { _count: { select: { grants: true } } },
      }),
    ]);

    const totalClaims = allPromos.reduce((s, p) => s + p._count.grants, 0);
    const totalDisbursed = allPromos.reduce(
      (s, p) => s + p._count.grants * Number(p.amount),
      0,
    );

    return {
      promotions: rows.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        type: p.type,
        amount: p.amount.toFixed(2),
        target_gender: p.targetGender,
        is_active: p.isActive ? 1 : 0,
        starts_at: p.startsAt,
        ends_at: p.endsAt,
        created_at: p.createdAt,
        claim_count: p._count.grants,
        total_disbursed: (p._count.grants * Number(p.amount)).toFixed(2),
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalPromotions: allPromos.length,
        activePromotions: allPromos.filter((p) => p.isActive).length,
        totalClaims,
        totalDisbursed: totalDisbursed.toFixed(2),
      },
    };
  }

  static async togglePromotionStatus(
    adminId: number,
    promoId: number,
    isActive: boolean,
  ) {
    const updated = await prisma.walletPromotion.update({
      where: { id: promoId },
      data: { isActive: Boolean(isActive) },
    });

    await prisma.adminAuditLog.create({
      data: {
        adminId,
        action: "PROMOTION_STATUS_TOGGLE",
        entityType: "promotion",
        entityId: String(promoId),
        afterState: { isActive: updated.isActive },
      },
    });

    return { id: updated.id, isActive: updated.isActive };
  }

  static async listAuditLogs(params: {
    search?: string;
    action?: string;
    entityType?: string;
    fromDate?: string;
    toDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const take = Math.min(Math.max(params.limit || 50, 1), 200);
    const skip = Math.max(params.offset || 0, 0);

    const where: Prisma.AdminAuditLogWhereInput = {};
    if (params.action && params.action !== "all") {
      where.action = params.action;
    }
    if (params.entityType && params.entityType !== "all") {
      where.entityType = params.entityType;
    }

    const createdAt = buildDateFilter(params);
    if (createdAt) where.createdAt = createdAt;

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { action: { contains: q } },
        { entityType: { contains: q } },
        { entityId: { contains: q } },
        { admin: { email: { contains: q } } },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [rows, total, todayLogs, distinctAdmins, distinctActions] =
      await Promise.all([
        prisma.adminAuditLog.findMany({
          where,
          include: { admin: { select: { email: true } } },
          orderBy: { createdAt: "desc" },
          take,
          skip,
        }),
        prisma.adminAuditLog.count({ where }),
        prisma.adminAuditLog.count({
          where: { createdAt: { gte: startOfToday } },
        }),
        prisma.adminAuditLog.groupBy({ by: ["adminId"] }),
        prisma.adminAuditLog.groupBy({ by: ["action"] }),
      ]);

    return {
      logs: rows.map((l) => ({
        id: l.id,
        admin_id: l.adminId,
        action: l.action,
        target_type: l.entityType,
        target_id: l.entityId,
        details: l.afterState
          ? JSON.stringify(l.afterState)
          : l.beforeState
            ? JSON.stringify(l.beforeState)
            : "",
        ip_address: l.ipAddress,
        created_at: l.createdAt,
        admin_email: l.admin.email,
      })),
      total,
      limit: take,
      offset: skip,
      stats: {
        totalLogs: total,
        todayLogs,
        uniqueAdmins: distinctAdmins.length,
        distinctActions: distinctActions.length,
      },
    };
  }

  static async listConfig() {
    const rows = await prisma.appConfig.findMany({
      orderBy: { configKey: "asc" },
    });
    return rows.map((r) => ({
      config_key: r.configKey,
      config_value: r.configValue,
      updated_at: r.updatedAt,
    }));
  }

  static async updateConfig(key: string, value: string) {
    await prisma.appConfig.upsert({
      where: { configKey: key },
      update: { configValue: value },
      create: { configKey: key, configValue: value },
    });
    return { key, value };
  }
}
