import { z } from "zod";

export const RequestWithdrawalSchema = z.object({
  amount: z.coerce
    .number()
    .min(100, "Minimum withdrawal amount is ₹100.00."),
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/, "Provide a valid UPI ID (e.g. name@upi)."),
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
});
