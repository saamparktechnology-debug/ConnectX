import { z } from "zod";

export const InitiateCallSchema = z.object({
  receiverUuid: z.string().trim().min(1, "receiverUuid is required."),
});
