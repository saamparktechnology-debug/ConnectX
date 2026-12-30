import { Router } from "express";
import { authenticate, requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { uploadVoice } from "../../shared/upload.js";
import { validate } from "../../shared/middleware/validate.js";
import { AdminReviewVerificationSchema } from "./verification.validator.js";
import { VerificationController } from "./verification.controller.js";

export const verificationRouter = Router();

verificationRouter.post(
  "/verifications/upload",
  authenticate,
  uploadVoice,
  asyncHandler(VerificationController.upload),
);
verificationRouter.post(
  "/verifications/submit",
  authenticate,
  asyncHandler(VerificationController.submit),
);
verificationRouter.post(
  "/admin/verifications/:id/review",
  requireAdmin,
  validate({ body: AdminReviewVerificationSchema }),
  asyncHandler(VerificationController.adminReview),
);
