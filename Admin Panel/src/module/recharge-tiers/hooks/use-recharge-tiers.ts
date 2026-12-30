"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RechargeTiersAdminService } from "../service/recharge-tiers.service";
import { UpsertRechargeTierPayload } from "../types/type";

export const RECHARGE_TIERS_KEY = ["admin", "recharge-tiers"];

export function useRechargeTiers() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: RECHARGE_TIERS_KEY,
    queryFn: () => RechargeTiersAdminService.listTiers(),
    staleTime: 15000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: UpsertRechargeTierPayload) =>
      RechargeTiersAdminService.createTier(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECHARGE_TIERS_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Partial<UpsertRechargeTierPayload>;
    }) => RechargeTiersAdminService.updateTier(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECHARGE_TIERS_KEY });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => RechargeTiersAdminService.deleteTier(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RECHARGE_TIERS_KEY });
    },
  });

  return {
    tiers: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    createTier: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateTier: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteTier: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
  };
}
