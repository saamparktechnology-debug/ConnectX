import { rechargesApi, type RechargeBonusTier } from "@/api/recharges";
import { useQuery } from "@tanstack/react-query";

export const bonusTiersKeys = {
  all: ["recharges", "bonus-tiers"] as const,
};

export function useBonusTiers() {
  return useQuery({
    queryKey: bonusTiersKeys.all,
    queryFn: async () => {
      const res = await rechargesApi.getBonusTiers();
      return res.tiers;
    },
    staleTime: 60_000,
  });
}

/**
 * Finds the highest active threshold tier where minAmount <= amount.
 */
export function findMatchingBonusTier(
  tiers: RechargeBonusTier[],
  amount: number | null,
): RechargeBonusTier | null {
  if (!amount || amount <= 0 || tiers.length === 0) return null;
  let matched: RechargeBonusTier | null = null;
  for (const t of tiers) {
    if (!t.isActive) continue;
    if (t.minAmount <= amount) {
      if (
        !matched ||
        t.minAmount > matched.minAmount ||
        (t.minAmount === matched.minAmount &&
          t.bonusPercent > matched.bonusPercent)
      ) {
        matched = t;
      }
    }
  }
  return matched;
}

export function computeBonusAmount(
  amount: number | null,
  tier: RechargeBonusTier | null,
): number {
  if (!amount || amount <= 0 || !tier || tier.bonusPercent <= 0) return 0;
  return Math.round(amount * (tier.bonusPercent / 100) * 100) / 100;
}
