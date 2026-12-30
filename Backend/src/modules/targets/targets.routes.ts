import { Router } from "express";
import { authenticate, requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { TargetsController } from "./targets.controller.js";

export const targetsRouter = Router();

targetsRouter.get("/users/me/target", authenticate, asyncHandler(TargetsController.getMyTarget));
targetsRouter.get("/admin/targets", requireAdmin, asyncHandler(TargetsController.adminList));
targetsRouter.post("/admin/targets", requireAdmin, asyncHandler(TargetsController.adminUpsert));
targetsRouter.delete("/admin/targets/:id", requireAdmin, asyncHandler(TargetsController.adminDelete));
targetsRouter.post("/admin/targets/award", requireAdmin, asyncHandler(TargetsController.adminAward));
