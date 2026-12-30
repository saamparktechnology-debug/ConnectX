import { apiClient } from "@/lib/api";
import { RechargeBonusTier, UpsertRechargeTierPayload } from "../types/type";

export class RechargeTiersAdminService {
  public static async listTiers(): Promise<RechargeBonusTier[]> {
    const res = await apiClient.get<{
      success: boolean;
      data: { tiers: RechargeBonusTier[] };
      error: null;
    }>("/admin/recharge-tiers");
    return res.data.data.tiers;
  }

  public static async createTier(
    payload: UpsertRechargeTierPayload,
  ): Promise<RechargeBonusTier> {
    const res = await apiClient.post<{
      success: boolean;
      data: RechargeBonusTier;
      error: null;
    }>("/admin/recharge-tiers", payload);
    return res.data.data;
  }

  public static async updateTier(
    id: number,
    payload: Partial<UpsertRechargeTierPayload>,
  ): Promise<RechargeBonusTier> {
    const res = await apiClient.patch<{
      success: boolean;
      data: RechargeBonusTier;
      error: null;
    }>(`/admin/recharge-tiers/${id}`, payload);
    return res.data.data;
  }

  public static async deleteTier(id: number): Promise<void> {
    await apiClient.delete(`/admin/recharge-tiers/${id}`);
  }
}
