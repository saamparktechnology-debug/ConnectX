import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AuthService } from "./auth.service.js";

export class AuthController {
  static async sendOtp(req: Request, res: Response) {
    const result = await AuthService.sendOtp(req.body.phone);
    sendSuccess(res, result);
  }

  static async verifyOtp(req: Request, res: Response) {
    const { phone, otp, deviceId } = req.body;
    const session = await AuthService.verifyOtp(phone, otp, deviceId);
    sendSuccess(res, session);
  }

  static async completeSignup(req: Request, res: Response) {
    const { onboardingToken, gender, nickname, birthYear, avatarUrl } = req.body;
    const session = await AuthService.completeSignup(onboardingToken, {
      gender,
      nickname,
      birthYear: birthYear ?? null,
      avatarUrl: avatarUrl ?? null,
    });
    sendSuccess(res, session, 201);
  }

  static async refreshToken(req: Request, res: Response) {
    const rotated = await AuthService.refreshAccessToken(req.body.refreshToken);
    sendSuccess(res, rotated);
  }

  static async logout(req: Request, res: Response) {
    const result = await AuthService.logout(req.body?.refreshToken);
    sendSuccess(res, result);
  }

  static async adminLogin(req: Request, res: Response) {
    const { email, password } = req.body;
    const session = await AuthService.adminLogin(email, password);
    sendSuccess(res, session);
  }

  static async adminForgotPassword(req: Request, res: Response) {
    const result = await AuthService.requestAdminPasswordReset(req.body.email);
    sendSuccess(res, result);
  }

  static async adminResetPassword(req: Request, res: Response) {
    const { email, token, newPassword } = req.body;
    await AuthService.resetAdminPassword(email, token, newPassword);
    sendSuccess(res, { message: "Password reset successfully" });
  }

  static async adminChangePassword(req: AuthenticatedRequest, res: Response) {
    const { oldPassword, newPassword } = req.body;
    await AuthService.changeAdminPassword(req.user!.id, oldPassword, newPassword);
    sendSuccess(res, { message: "Password changed successfully" });
  }
}
