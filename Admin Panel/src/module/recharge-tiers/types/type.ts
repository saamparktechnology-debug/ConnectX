export interface RechargeBonusTier {
  id: number;
  title: string | null;
  minAmount: number;
  bonusPercent: number;
  badgeText: string | null;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertRechargeTierPayload {
  title?: string | null;
  minAmount: number;
  bonusPercent: number;
  badgeText?: string | null;
  isFeatured?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}
