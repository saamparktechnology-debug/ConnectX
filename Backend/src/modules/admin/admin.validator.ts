import { z } from "zod";

export const ManualLedgerAdjustSchema = z.object({
  userId: z.coerce.number().int().positive("Valid userId is required."),
  amount: z.coerce.number().positive("Amount must be a positive number."),
  direction: z.enum(["credit", "debit"]),
  reason: z.string().trim().min(2, "Reason is required.").max(500),
});

export const UserSuspensionSchema = z.object({
  suspend: z.boolean().optional(),
  isSuspended: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});
