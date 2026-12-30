import { Prisma } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { PayUService } from "./payu.service.js";
import { RechargeTiersService } from "./recharge-tiers.service.js";
import { WalletService } from "../wallet/wallet.service.js";

const RECHARGE_TAX_RATE = 0.04;

export class RechargesService {
  static async initiateRecharge(
    userId: number,
    amount: number,
    idempotencyKey?: string,
  ) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    const baseAmount = Number(Number(amount).toFixed(2));
    const taxAmount = Number((baseAmount * RECHARGE_TAX_RATE).toFixed(2));
    const totalAmount = Number((baseAmount + taxAmount).toFixed(2));
    const rechargeUuid = uuidv4();
    const key = idempotencyKey || `rcg:${userId}:${rechargeUuid}`;

    const recharge = await prisma.recharge.create({
      data: {
        uuid: rechargeUuid,
        userId,
        baseAmount: new Prisma.Decimal(baseAmount.toFixed(2)),
        taxAmount: new Prisma.Decimal(taxAmount.toFixed(2)),
        totalAmount: new Prisma.Decimal(totalAmount.toFixed(2)),
        currency: "INR",
        status: "pending",
        pgProvider: "payu",
        pgOrderId: rechargeUuid,
        idempotencyKey: key,
      },
    });

    const callbackUrl = `${env.PUBLIC_BASE_URL || `http://localhost:${env.PORT}`}/api/v1/recharges/payu/callback`;
    const checkoutParams = {
      txnid: recharge.uuid,
      amount: totalAmount.toFixed(2),
      productinfo: `ConnectX24 Wallet Recharge (${baseAmount.toFixed(2)} INR)`,
      firstname: user.nickname || "ConnectX24 User",
      email: `${user.publicId || user.id}@connectx.app`,
      phone: user.phone,
      surl: callbackUrl,
      furl: callbackUrl,
      udf1: String(user.id),
      udf2: String(recharge.id),
    };

    const hash = PayUService.generateRequestHash(checkoutParams);

    await prisma.recharge.update({
      where: { id: recharge.id },
      data: { pgHash: hash },
    });

    return {
      rechargeId: recharge.id,
      rechargeUuid: recharge.uuid,
      baseAmount: baseAmount.toFixed(2),
      taxAmount: taxAmount.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
      currency: "INR",
      payuBaseUrl: env.PAYU_BASE_URL,
      payuPayload: {
        key: env.PAYU_MERCHANT_KEY,
        ...checkoutParams,
        hash,
      },
    };
  }

  static async processCallback(payload: Record<string, string | undefined>) {
    const txnid = payload.txnid;
    if (!txnid) {
      throw new AppError(400, "MISSING_TXNID", "PayU callback missing txnid.");
    }

    const hashValid = PayUService.verifyCallbackHash(payload);
    if (!hashValid && env.NODE_ENV === "production") {
      throw new AppError(400, "INVALID_PAYU_HASH", "PayU callback signature mismatch.");
    }

    const recharge = await prisma.recharge.findUnique({
      where: { uuid: txnid },
    });
    if (!recharge) {
      throw new AppError(404, "RECHARGE_NOT_FOUND", "Recharge order not found.");
    }

    const pgStatus = (payload.status || "").toLowerCase();
    const providerTxnId = payload.mihpayid || `${txnid}:${Date.now()}`;

    await prisma.$transaction(async (tx) => {
      // Log payment webhook event idempotently
      await tx.paymentTransaction.upsert({
        where: {
          provider_providerTxnId: {
            provider: "payu",
            providerTxnId,
          },
        },
        update: { processed: true, rawPayload: payload as Prisma.InputJsonValue },
        create: {
          provider: "payu",
          eventType: `payu_${pgStatus || "callback"}`,
          providerTxnId,
          rawPayload: payload as Prisma.InputJsonValue,
          rechargeId: recharge.id,
          processed: true,
        },
      });

      if (recharge.status === "success") {
        return; // Already credited
      }

      if (pgStatus === "success") {
        await tx.recharge.update({
          where: { id: recharge.id },
          data: {
            status: "success",
            pgTxnId: payload.mihpayid ?? recharge.pgTxnId,
            pgStatus: payload.status ?? "success",
          },
        });

        await this.creditRechargeAndBonus(tx, recharge);
      } else {
        const nextStatus =
          pgStatus === "cancel" || pgStatus === "usercancelled"
            ? "user_cancelled"
            : "failed";
        await tx.recharge.update({
          where: { id: recharge.id },
          data: {
            status: nextStatus,
            pgTxnId: payload.mihpayid ?? recharge.pgTxnId,
            pgStatus: payload.status ?? nextStatus,
          },
        });
      }
    });

    return { ok: true };
  }

  static async manualReconcile(adminId: number, rechargeId: number, note: string) {
    const recharge = await prisma.recharge.findUnique({
      where: { id: rechargeId },
    });
    if (!recharge) {
      throw new AppError(404, "RECHARGE_NOT_FOUND", "Recharge order not found.");
    }
    if (recharge.status === "success") {
      throw new AppError(
        409,
        "ALREADY_RECONCILED",
        "This recharge is already marked as success.",
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.recharge.update({
        where: { id: recharge.id },
        data: {
          status: "success",
          pgStatus: "manual_reconcile",
        },
      });

      const creditInfo = await this.creditRechargeAndBonus(tx, recharge, {
        reconciledByAdmin: adminId,
        note,
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: "RECHARGE_MANUAL_RECONCILE",
          entityType: "recharge",
          entityId: String(recharge.id),
          beforeState: { status: recharge.status },
          afterState: {
            status: "success",
            note,
            baseCredited: recharge.baseAmount.toFixed(2),
            bonusCredited: creditInfo.bonusAmount.toFixed(2),
          },
        },
      });

      return creditInfo;
    });

    return {
      rechargeId: recharge.id,
      status: "success",
      creditedBase: recharge.baseAmount.toFixed(2),
      creditedBonus: result.bonusAmount.toFixed(2),
    };
  }

  private static async creditRechargeAndBonus(
    tx: Prisma.TransactionClient,
    recharge: { id: number; uuid: string; userId: number; baseAmount: Prisma.Decimal },
    extraMeta?: Record<string, unknown>,
  ) {
    const baseNum = Number(recharge.baseAmount);

    await WalletService.mutateBalance(tx, {
      userId: recharge.userId,
      type: "recharge",
      direction: "credit",
      amount: baseNum,
      referenceType: "recharge",
      referenceId: recharge.id,
      referenceUuid: recharge.uuid,
      idempotencyKey: `recharge_credit:${recharge.uuid}`,
      metadata: {
        rechargeUuid: recharge.uuid,
        baseAmount: baseNum.toFixed(2),
        ...(extraMeta ?? {}),
      },
    });

    const tierMatch = await RechargeTiersService.findBestTierForAmount(tx, baseNum);
    if (tierMatch && tierMatch.bonusAmount > 0) {
      await WalletService.mutateBalance(tx, {
        userId: recharge.userId,
        type: "promotion",
        direction: "credit",
        amount: tierMatch.bonusAmount,
        referenceType: "recharge_bonus",
        referenceId: recharge.id,
        referenceUuid: recharge.uuid,
        idempotencyKey: `recharge_bonus:${recharge.uuid}`,
        metadata: {
          reason: "recharge_threshold_bonus",
          tierId: tierMatch.tierId,
          tierTitle: tierMatch.title,
          minAmount: tierMatch.minAmount,
          bonusPercent: tierMatch.bonusPercent,
          bonusAmount: tierMatch.bonusAmount.toFixed(2),
        },
      });
      return { bonusAmount: tierMatch.bonusAmount };
    }

    return { bonusAmount: 0 };
  }

  static async getInvoice(userId: number, idOrUuid: string) {
    const isNumeric = /^\d+$/.test(idOrUuid);
    const recharge = await prisma.recharge.findFirst({
      where: {
        userId,
        ...(isNumeric ? { id: parseInt(idOrUuid, 10) } : { uuid: idOrUuid }),
      },
      include: {
        user: {
          select: { publicId: true, nickname: true, realName: true, phone: true },
        },
      },
    });

    if (!recharge) {
      throw new AppError(404, "INVOICE_NOT_FOUND", "Recharge invoice not found.");
    }

    const invoiceNumber = `INV-CX-${recharge.createdAt.getFullYear()}-${String(recharge.id).padStart(6, "0")}`;

    return {
      invoiceNumber,
      rechargeId: recharge.id,
      rechargeUuid: recharge.uuid,
      issuedAt: recharge.createdAt,
      status: recharge.status,
      currency: recharge.currency,
      baseAmount: recharge.baseAmount.toFixed(2),
      taxAmount: recharge.taxAmount.toFixed(2),
      totalAmount: recharge.totalAmount.toFixed(2),
      paymentMethod: (recharge.pgProvider || "PayU").toUpperCase(),
      transactionId: recharge.pgTxnId || recharge.pgOrderId || recharge.uuid,
      customer: {
        publicId: recharge.user.publicId,
        name: recharge.user.realName || recharge.user.nickname,
        phone: recharge.user.phone,
      },
    };
  }
}
