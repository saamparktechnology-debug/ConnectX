import { z } from "zod";

export const InitiateRechargeSchema = z.object({
  amount: z.coerce
    .number()
    .min(10, "Minimum recharge amount is ₹10.")
    .max(50000, "Maximum recharge amount is ₹50,000."),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
