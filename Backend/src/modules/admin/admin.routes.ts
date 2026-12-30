import { Router } from "express";
import { requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { validate } from "../../shared/middleware/validate.js";
import {
  ManualLedgerAdjustSchema,
  UserSuspensionSchema,
} from "./admin.validator.js";
import { AdminController } from "./admin.controller.js";

export const adminRouter = Router();

adminRouter.use("/admin", requireAdmin);

adminRouter.get(
  "/admin/dashboard/overview",
  asyncHandler(AdminController.dashboardOverview),
);

adminRouter.get("/admin/users", asyncHandler(AdminController.listUsers));
adminRouter.post(
  "/admin/users/:id/suspension",
  validate({ body: UserSuspensionSchema }),
  asyncHandler(AdminController.setUserSuspension),
);
adminRouter.patch(
  "/admin/users/:id/suspension",
  validate({ body: UserSuspensionSchema }),
  asyncHandler(AdminController.setUserSuspension),
);
adminRouter.patch(
  "/admin/users/:id/category",
  asyncHandler(AdminController.setUserCategory),
);
adminRouter.delete(
  "/admin/users/:id/hard-delete",
  asyncHandler(AdminController.hardDeleteUser),
);

adminRouter.get("/admin/calls", asyncHandler(AdminController.listCalls));
adminRouter.get("/admin/recharges", asyncHandler(AdminController.listRecharges));
adminRouter.get("/admin/ledger", asyncHandler(AdminController.listLedger));
adminRouter.post(
  "/admin/ledger/adjust",
  validate({ body: ManualLedgerAdjustSchema }),
  asyncHandler(AdminController.manualLedgerAdjust),
);

adminRouter.get(
  "/admin/verifications/pending",
  asyncHandler(AdminController.listVerifications),
);
adminRouter.get(
  "/admin/verifications",
  asyncHandler(AdminController.listVerifications),
);

adminRouter.get(
  "/admin/withdrawals/pending",
  asyncHandler(AdminController.listWithdrawals),
);
adminRouter.get(
  "/admin/withdrawals",
  asyncHandler(AdminController.listWithdrawals),
);

adminRouter.get(
  "/admin/ratings/flagged",
  asyncHandler(AdminController.listFlaggedReviews),
);

adminRouter.get("/admin/promotions", asyncHandler(AdminController.listPromotions));
adminRouter.patch(
  "/admin/promotions/:id/status",
  asyncHandler(AdminController.togglePromotionStatus),
);

adminRouter.get("/admin/audit-logs", asyncHandler(AdminController.listAuditLogs));

adminRouter.get("/admin/config", asyncHandler(AdminController.listConfig));
adminRouter.patch(
  "/admin/config/:key",
  asyncHandler(AdminController.updateConfig),
);
