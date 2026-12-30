import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AppError } from "../../shared/errors.js";
import { env } from "../../config/env.js";
import { VerificationService } from "./verification.service.js";

export class VerificationController {
  static async upload(req: AuthenticatedRequest, res: Response) {
    if (!req.file) {
      throw new AppError(
        400,
        "NO_FILE",
        "No audio file received under field 'voice'.",
      );
    }
    const publicBase = env.PUBLIC_BASE_URL || `http://localhost:${env.PORT}`;
    const voiceUrl = `${publicBase}/uploads/recordings/${req.file.filename}`;
    sendSuccess(
      res,
      {
        voiceUrl,
        sizeBytes: req.file.size,
        mime: req.file.mimetype,
      },
      201,
    );
  }

  static async submit(req: AuthenticatedRequest, res: Response) {
    const result = await VerificationService.submitVoice(req.user!.id, req.body);
    sendSuccess(res, result, 201);
  }

  static async adminReview(req: AuthenticatedRequest, res: Response) {
    const { action, reasonCode, reasonNote } = req.body;
    const result = await VerificationService.reviewSubmission(
      req.user!.id,
      parseInt(req.params.id, 10),
      action,
      reasonCode,
      reasonNote,
    );
    sendSuccess(res, result);
  }
}
