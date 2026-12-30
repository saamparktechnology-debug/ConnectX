import { z } from "zod";

export const AdminReviewVerificationSchema = z.object({
  action: z.enum(["approve", "reject", "approved", "rejected"]),
  reasonCode: z.string().max(64).optional(),
  reasonNote: z.string().max(500).optional(),
});
