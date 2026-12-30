import type { Prisma } from "@prisma/client";
import { WalletService } from "../wallet/wallet.service.js";

export class PromotionsService {
  static async evaluateOnboardingPromotions(
    tx: Prisma.TransactionClient,
    userId: number,
    gender?: string,
  ): Promise<void> {
    const now = new Date();
    const activePromos = await tx.walletPromotion.findMany({
      where: {
        type: "onboarding",
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        OR: [{ targetGender: "all" }, ...(gender ? [{ targetGender: gender }] : [])],
      },
    });

    for (const promo of activePromos) {
      const existingGrant = await tx.walletPromotionGrant.findUnique({
        where: {
          promotionId_userId: {
            promotionId: promo.id,
            userId,
          },
        },
      });
      if (existingGrant) continue;

      const mutation = await WalletService.mutateBalance(tx, {
        userId,
        type: "promotion",
        direction: "credit",
        amount: Number(promo.amount),
        referenceType: "promotion",
        referenceId: promo.id,
        idempotencyKey: `promo:${promo.id}:user:${userId}`,
        metadata: {
          promo_code: promo.code,
          promo_name: promo.name,
        },
      });

      await tx.walletPromotionGrant.create({
        data: {
          promotionId: promo.id,
          userId,
          txnId: mutation.txnId,
        },
      });
    }
  }
}
