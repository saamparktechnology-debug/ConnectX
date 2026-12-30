import { Router } from "express";
import { authenticate, requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import {
  financialRateLimiter,
  idempotency,
} from "../../shared/middleware/rateLimiter.js";
import { validate } from "../../shared/middleware/validate.js";
import { InitiateRechargeSchema } from "./recharges.validator.js";
import { RechargesController } from "./recharges.controller.js";

export const rechargesRouter = Router();

rechargesRouter.get(
  "/recharges/bonus-tiers",
  authenticate,
  asyncHandler(RechargesController.listActiveTiers),
);
rechargesRouter.post(
  "/recharges/initiate",
  authenticate,
  financialRateLimiter,
  idempotency("recharge"),
  validate({ body: InitiateRechargeSchema }),
  asyncHandler(RechargesController.initiate),
);
rechargesRouter.post(
  "/recharges/payu/callback",
  asyncHandler(RechargesController.payuCallback),
);
rechargesRouter.get(
  "/recharges/:idOrUuid/invoice",
  authenticate,
  asyncHandler(RechargesController.getInvoice),
);

rechargesRouter.get(
  "/admin/recharge-tiers",
  requireAdmin,
  asyncHandler(RechargesController.adminListTiers),
);
rechargesRouter.post(
  "/admin/recharge-tiers",
  requireAdmin,
  asyncHandler(RechargesController.adminCreateTier),
);
rechargesRouter.patch(
  "/admin/recharge-tiers/:id",
  requireAdmin,
  asyncHandler(RechargesController.adminUpdateTier),
);
rechargesRouter.delete(
  "/admin/recharge-tiers/:id",
  requireAdmin,
  asyncHandler(RechargesController.adminDeleteTier),
);
rechargesRouter.post(
  "/admin/recharges/:id/reconcile",
  requireAdmin,
  asyncHandler(RechargesController.adminReconcile),
);
