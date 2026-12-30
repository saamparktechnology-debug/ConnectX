import { Router } from "express";
import { authenticate, requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import {
  financialRateLimiter,
  idempotency,
} from "../../shared/middleware/rateLimiter.js";
import { validate } from "../../shared/middleware/validate.js";
import { RequestWithdrawalSchema } from "./withdrawals.validator.js";
import { WithdrawalsController } from "./withdrawals.controller.js";

export const withdrawalsRouter = Router();

withdrawalsRouter.post(
  "/withdrawals/request",
  authenticate,
  financialRateLimiter,
  idempotency("withdrawal"),
  validate({ body: RequestWithdrawalSchema }),
  asyncHandler(WithdrawalsController.request),
);
withdrawalsRouter.get(
  "/withdrawals/history",
  authenticate,
  asyncHandler(WithdrawalsController.history),
);
withdrawalsRouter.post(
  "/admin/withdrawals/:id/settle",
  requireAdmin,
  asyncHandler(WithdrawalsController.adminSettle),
);
