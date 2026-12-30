import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { RatingsService } from "./ratings.service.js";

export class RatingsController {
  static async getPending(req: AuthenticatedRequest, res: Response) {
    const pending = await RatingsService.getPendingForCaller(req.user!.id);
    sendSuccess(res, pending);
  }

  static async submit(req: AuthenticatedRequest, res: Response) {
    const { callId, rating, review } = req.body;
    const result = await RatingsService.submitRating(
      req.user!.id,
      callId,
      rating,
      review,
    );
    sendSuccess(res, result, 201);
  }
}
