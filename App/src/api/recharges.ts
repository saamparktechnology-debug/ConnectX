// src/api/recharges.ts
import { get, post } from "./client";

export type RechargeBonusTier = {
  id: number;
  title: string | null;
  minAmount: number;
  bonusPercent: number;
  badgeText: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type RechargeInitiateResponse = {
  rechargeUuid: string;
  payuCheckoutUrl: string;
  params: {
    key: string;
    txnid: string;
    amount: string;
    productinfo: string;
    firstname: string;
    email: string;
    phone: string;
    surl: string;
    furl: string;
    hash: string;
  };
};

export const rechargesApi = {
  getBonusTiers() {
    return get<{ tiers: RechargeBonusTier[] }>("/recharges/bonus-tiers");
  },

  initiate(amount: number, idempotencyKey: string) {
    return post<RechargeInitiateResponse>(
      "/recharges/initiate",
      { amount, idempotencyKey },
      { headers: { "x-idempotency-key": idempotencyKey } },
    );
  },
};
