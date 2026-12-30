import { Prisma, type WalletDirection, type WalletTxnType } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";
import { emitToUser } from "../../socket/socket.server.js";

export interface MutateBalanceInput {
  userId: number;
  type: WalletTxnType;
  direction: WalletDirection;
  amount: number;
  referenceType: string;
  referenceId: number;
  referenceUuid?: string | null;
  idempotencyKey?: string | null;
  metadata?: Record<string, unknown> | null;
  allowNegative?: boolean;
}

export interface MutateBalanceResult {
  txnId: number;
  txnUuid: string;
  balanceBefore: string;
  balanceAfter: string;
  alreadyApplied: boolean;
}

export class WalletService {
  static async mutateBalance(
    tx: Prisma.TransactionClient,
    input: MutateBalanceInput,
  ): Promise<MutateBalanceResult> {
    const amountNum = Number(input.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      throw new AppError(400, "INVALID_AMOUNT", "Mutation amount must be positive.");
    }

    if (input.idempotencyKey) {
      const existing = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return {
          txnId: existing.id,
          txnUuid: existing.uuid,
          balanceBefore: existing.balanceBefore.toFixed(2),
          balanceAfter: existing.balanceAfter.toFixed(2),
          alreadyApplied: true,
        };
      }
    }

    const user = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, walletBalance: true },
    });

    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "Wallet owner not found.");
    }

    const before = Number(user.walletBalance);
    const delta = input.direction === "credit" ? amountNum : -amountNum;
    const afterRaw = Number((before + delta).toFixed(2));

    if (!input.allowNegative && afterRaw < 0) {
      throw new AppError(
        400,
        "INSUFFICIENT_BALANCE",
        "Insufficient wallet balance for this operation.",
      );
    }

    const after = Math.max(0, afterRaw);
    const txnUuid = uuidv4();

    await tx.user.update({
      where: { id: input.userId },
      data: { walletBalance: new Prisma.Decimal(after.toFixed(2)) },
    });

    const created = await tx.walletTransaction.create({
      data: {
        uuid: txnUuid,
        userId: input.userId,
        type: input.type,
        direction: input.direction,
        amount: new Prisma.Decimal(amountNum.toFixed(2)),
        balanceBefore: new Prisma.Decimal(before.toFixed(2)),
        balanceAfter: new Prisma.Decimal(after.toFixed(2)),
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        referenceUuid: input.referenceUuid ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        metadata: (input.metadata ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
    });

    // Notify connected client asynchronously after balance update
    setImmediate(() => {
      emitToUser(input.userId, "wallet:updated", {
        balance: after.toFixed(2),
        type: input.type,
        direction: input.direction,
        amount: amountNum.toFixed(2),
      });
    });

    return {
      txnId: created.id,
      txnUuid: created.uuid,
      balanceBefore: before.toFixed(2),
      balanceAfter: after.toFixed(2),
      alreadyApplied: false,
    };
  }

  static async getBalance(userId: number): Promise<{ balance: string }> {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { walletBalance: true },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }
    return { balance: user.walletBalance.toFixed(2) };
  }

  static async getUserHistory(userId: number, limit = 20, offset = 0) {
    const take = Math.min(Math.max(limit, 1), 100);
    const skip = Math.max(offset, 0);

    const rows = await prisma.walletTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      skip,
    });

    return rows.map((r) => ({
      id: r.id,
      uuid: r.uuid,
      user_id: r.userId,
      type: r.type,
      direction: r.direction,
      amount: r.amount.toFixed(2),
      balance_before: r.balanceBefore.toFixed(2),
      balance_after: r.balanceAfter.toFixed(2),
      reference_type: r.referenceType,
      reference_id: r.referenceId,
      reference_uuid: r.referenceUuid,
      metadata: r.metadata,
      created_at: r.createdAt,
    }));
  }
}
