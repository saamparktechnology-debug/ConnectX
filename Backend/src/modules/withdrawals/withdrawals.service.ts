import { Prisma } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";
import { WalletService } from "../wallet/wallet.service.js";

const MIN_WITHDRAWAL_INR = 100.0;
const WITHDRAWAL_TAX_RATE = 0.025;

export class WithdrawalsService {
  static async requestWithdrawal(
    userId: number,
    amount: number,
    upiId: string,
    idempotencyKey?: string,
  ) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }
    if (user.gender !== "female") {
      throw new AppError(
        403,
        "COMPANIONS_ONLY",
        "Only verified female companions can request withdrawals.",
      );
    }

    const requestedAmount = Number(Number(amount).toFixed(2));
    if (requestedAmount < MIN_WITHDRAWAL_INR) {
      throw new AppError(
        400,
        "BELOW_MINIMUM",
        `Minimum withdrawal is ₹${MIN_WITHDRAWAL_INR.toFixed(2)}.`,
      );
    }
    if (Number(user.walletBalance) < requestedAmount) {
      throw new AppError(
        400,
        "INSUFFICIENT_BALANCE",
        "Insufficient wallet balance for withdrawal.",
      );
    }

    const taxAmount = Number((requestedAmount * WITHDRAWAL_TAX_RATE).toFixed(2));
    const netAmount = Number((requestedAmount - taxAmount).toFixed(2));
    const withdrawalUuid = uuidv4();
    const key = idempotencyKey || `wd:${userId}:${withdrawalUuid}`;

    const withdrawal = await prisma.$transaction(async (tx) => {
      const created = await tx.withdrawal.create({
        data: {
          uuid: withdrawalUuid,
          userId,
          requestedAmount: new Prisma.Decimal(requestedAmount.toFixed(2)),
          taxAmount: new Prisma.Decimal(taxAmount.toFixed(2)),
          netAmount: new Prisma.Decimal(netAmount.toFixed(2)),
          payoutMethod: "upi",
          payoutUpiId: upiId.trim(),
          status: "pending",
          idempotencyKey: key,
        },
      });

      await WalletService.mutateBalance(tx, {
        userId,
        type: "withdrawal",
        direction: "debit",
        amount: requestedAmount,
        referenceType: "withdrawal",
        referenceId: created.id,
        referenceUuid: created.uuid,
        idempotencyKey: `wd_debit:${created.uuid}`,
        metadata: {
          upiId: created.payoutUpiId,
          taxAmount: taxAmount.toFixed(2),
          netAmount: netAmount.toFixed(2),
        },
      });

      return created;
    });

    return {
      id: withdrawal.id,
      uuid: withdrawal.uuid,
      requestedAmount: withdrawal.requestedAmount.toFixed(2),
      taxAmount: withdrawal.taxAmount.toFixed(2),
      netAmount: withdrawal.netAmount.toFixed(2),
      payoutMethod: withdrawal.payoutMethod,
      payoutUpiId: withdrawal.payoutUpiId,
      status: withdrawal.status,
      createdAt: withdrawal.createdAt,
    };
  }

  static async getUserHistory(userId: number, limit = 20, offset = 0) {
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = Math.max(offset, 0);

    const [rows, total] = await Promise.all([
      prisma.withdrawal.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.withdrawal.count({ where: { userId } }),
    ]);

    return {
      withdrawals: rows.map((r) => ({
        id: r.id,
        uuid: r.uuid,
        requestedAmount: r.requestedAmount.toFixed(2),
        taxAmount: r.taxAmount.toFixed(2),
        netAmount: r.netAmount.toFixed(2),
        payoutMethod: r.payoutMethod,
        payoutUpiId: r.payoutUpiId,
        status: r.status,
        processedAt: r.processedAt,
        adminNote: r.adminNote,
        createdAt: r.createdAt,
      })),
      total,
    };
  }

  static async settleWithdrawal(
    adminId: number,
    withdrawalId: number,
    action: "paid" | "rejected" | "approve" | "reject",
    note?: string,
  ) {
    const normalizedAction =
      action === "approve" ? "paid" : action === "reject" ? "rejected" : action;
    if (normalizedAction !== "paid" && normalizedAction !== "rejected") {
      throw new AppError(
        400,
        "INVALID_ACTION",
        "Action must be 'paid' or 'rejected'.",
      );
    }

    const withdrawal = await prisma.withdrawal.findUnique({
      where: { id: withdrawalId },
    });
    if (!withdrawal) {
      throw new AppError(404, "WITHDRAWAL_NOT_FOUND", "Withdrawal not found.");
    }
    if (withdrawal.status !== "pending") {
      throw new AppError(
        409,
        "ALREADY_PROCESSED",
        `Withdrawal is already '${withdrawal.status}'.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.withdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: normalizedAction,
          processedBy: adminId,
          processedAt: new Date(),
          adminNote: note?.trim() || null,
        },
      });

      if (normalizedAction === "rejected") {
        await WalletService.mutateBalance(tx, {
          userId: withdrawal.userId,
          type: "withdrawal_refund",
          direction: "credit",
          amount: Number(withdrawal.requestedAmount),
          referenceType: "withdrawal",
          referenceId: withdrawal.id,
          referenceUuid: withdrawal.uuid,
          idempotencyKey: `wd_refund:${withdrawal.uuid}`,
          metadata: {
            reason: note?.trim() || "Withdrawal rejected by admin",
            processedBy: adminId,
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action:
            normalizedAction === "paid"
              ? "WITHDRAWAL_PAID"
              : "WITHDRAWAL_REJECTED",
          entityType: "withdrawal",
          entityId: String(withdrawal.id),
          beforeState: { status: "pending" },
          afterState: {
            status: normalizedAction,
            requestedAmount: withdrawal.requestedAmount.toFixed(2),
            netAmount: withdrawal.netAmount.toFixed(2),
            note: note?.trim() || null,
          },
        },
      });
    });

    return {
      id: withdrawal.id,
      status: normalizedAction,
    };
  }
}
