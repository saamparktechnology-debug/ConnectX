import { z } from "zod";

export const InitiateRechargeSchema = z.object({
  amount: z.coerce
    .number()
    .min(100, "Minimum recharge amount is ₹100.")
    .max(50000, "Maximum recharge amount is ₹50,000."),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
