import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { uploadAvatar } from "../../shared/upload.js";
import { UsersController } from "./users.controller.js";

export const usersRouter = Router();

usersRouter.post(
  "/users/onboarding/complete",
  authenticate,
  asyncHandler(UsersController.completeOnboarding),
);
usersRouter.get("/users/me", authenticate, asyncHandler(UsersController.getMe));
usersRouter.patch("/users/me", authenticate, asyncHandler(UsersController.updateMe));
usersRouter.post(
  "/users/avatar",
  authenticate,
  uploadAvatar,
  asyncHandler(UsersController.uploadAvatar),
);
usersRouter.post(
  "/users/devices/push-token",
  authenticate,
  asyncHandler(UsersController.registerPushToken),
);
usersRouter.get("/config", authenticate, asyncHandler(UsersController.getConfig));
usersRouter.get("/languages", authenticate, asyncHandler(UsersController.listLanguages));
usersRouter.post(
  "/users/me/accept-terms",
  authenticate,
  asyncHandler(UsersController.acceptTerms),
);
usersRouter.post(
  "/users/me/acknowledge-channels",
  authenticate,
  asyncHandler(UsersController.acknowledgeChannels),
);
usersRouter.post(
  "/users/me/phone/request",
  authenticate,
  asyncHandler(UsersController.requestPhoneChange),
);
usersRouter.post(
  "/users/me/phone/verify",
  authenticate,
  asyncHandler(UsersController.verifyPhoneChange),
);
usersRouter.post(
  "/users/me/delete",
  authenticate,
  asyncHandler(UsersController.selfDelete),
);
usersRouter.post(
  "/users/me/notify-online",
  authenticate,
  asyncHandler(UsersController.notifyOnline),
);
usersRouter.get(
  "/users/me/notifications",
  authenticate,
  asyncHandler(UsersController.listNotifications),
);
usersRouter.post(
  "/users/me/notifications/read",
  authenticate,
  asyncHandler(UsersController.markNotificationsRead),
);
usersRouter.post(
  "/users/me/notifications/clear",
  authenticate,
  asyncHandler(UsersController.clearNotifications),
);
usersRouter.get("/users/discover", authenticate, asyncHandler(UsersController.discover));
usersRouter.post("/users/presence", authenticate, asyncHandler(UsersController.setPresence));
usersRouter.patch(
  "/users/status/online",
  authenticate,
  asyncHandler(UsersController.toggleOnline),
);
