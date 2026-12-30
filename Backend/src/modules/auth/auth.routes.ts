import { Router } from "express";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { requireAdmin } from "../../shared/middleware/auth.js";
import {
  otpSendRateLimiter,
  otpVerifyRateLimiter,
} from "../../shared/middleware/rateLimiter.js";
import { validate } from "../../shared/middleware/validate.js";
import {
  SendOtpSchema,
  VerifyOtpSchema,
  CompleteSignupSchema,
  RefreshTokenSchema,
  AdminLoginSchema,
} from "./auth.validator.js";
import { AuthController } from "./auth.controller.js";

export const authRouter = Router();

authRouter.post(
  "/auth/otp/send",
  otpSendRateLimiter,
  validate({ body: SendOtpSchema }),
  asyncHandler(AuthController.sendOtp),
);

authRouter.post(
  "/auth/otp/verify",
  otpVerifyRateLimiter,
  validate({ body: VerifyOtpSchema }),
  asyncHandler(AuthController.verifyOtp),
);

authRouter.post(
  "/users/onboarding/create",
  validate({ body: CompleteSignupSchema }),
  asyncHandler(AuthController.completeSignup),
);

authRouter.post(
  "/auth/token/refresh",
  validate({ body: RefreshTokenSchema }),
  asyncHandler(AuthController.refreshToken),
);

authRouter.post("/auth/logout", asyncHandler(AuthController.logout));

authRouter.post(
  "/admin/auth/login",
  validate({ body: AdminLoginSchema }),
  asyncHandler(AuthController.adminLogin),
);

authRouter.post(
  "/admin/auth/forgot-password",
  asyncHandler(AuthController.adminForgotPassword),
);

authRouter.post(
  "/admin/auth/reset-password",
  asyncHandler(AuthController.adminResetPassword),
);

authRouter.post(
  "/admin/auth/change-password",
  requireAdmin,
  asyncHandler(AuthController.adminChangePassword),
);
