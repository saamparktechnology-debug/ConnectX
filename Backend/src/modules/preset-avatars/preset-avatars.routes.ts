import { Router } from "express";
import { requireAdmin } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { uploadPresetAvatar } from "../../shared/upload.js";
import { PresetAvatarsController } from "./preset-avatars.controller.js";

export const presetAvatarsRouter = Router();

// Public endpoint used by Mobile App during signup and Edit Profile (?gender=male|female)
presetAvatarsRouter.get(
  "/users/preset-avatars",
  asyncHandler(PresetAvatarsController.listPublic),
);

// Admin Master CRUD endpoints
presetAvatarsRouter.get(
  "/admin/preset-avatars",
  requireAdmin,
  asyncHandler(PresetAvatarsController.listAdmin),
);

presetAvatarsRouter.post(
  "/admin/preset-avatars",
  requireAdmin,
  uploadPresetAvatar,
  asyncHandler(PresetAvatarsController.create),
);

presetAvatarsRouter.patch(
  "/admin/preset-avatars/:id",
  requireAdmin,
  uploadPresetAvatar,
  asyncHandler(PresetAvatarsController.update),
);

presetAvatarsRouter.delete(
  "/admin/preset-avatars/:id",
  requireAdmin,
  asyncHandler(PresetAvatarsController.remove),
);
