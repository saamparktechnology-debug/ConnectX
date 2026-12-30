import { z } from "zod";

export const SubmitRatingSchema = z.object({
  callId: z.coerce.number().int().positive("Valid callId is required."),
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().max(1000).optional(),
});
