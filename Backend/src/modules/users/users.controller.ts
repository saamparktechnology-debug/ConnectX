import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AppError } from "../../shared/errors.js";
import { env } from "../../config/env.js";
import { UsersService } from "./users.service.js";

export class UsersController {
  static async completeOnboarding(req: AuthenticatedRequest, res: Response) {
    const result = await UsersService.completeOnboarding(
      req.user!.id,
      req.user!.gender,
      req.body,
    );
    sendSuccess(res, result);
  }

  static async getMe(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.getMe(req.user!.id);
    sendSuccess(res, data);
  }

  static async updateMe(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.updateMe(req.user!.id, req.body);
    sendSuccess(res, data);
  }

  static async uploadAvatar(req: AuthenticatedRequest, res: Response) {
    if (!req.file) {
      throw new AppError(400, "NO_FILE", "No image received under field 'avatar'.");
    }
    const publicBase = env.PUBLIC_BASE_URL || `http://localhost:${env.PORT}`;
    const avatarUrl = `${publicBase}/uploads/avatars/${req.file.filename}`;
    await UsersService.updateAvatarUrl(req.user!.id, avatarUrl);
    sendSuccess(
      res,
      {
        avatarUrl,
        sizeBytes: req.file.size,
        mime: req.file.mimetype,
      },
      201,
    );
  }

  static async registerPushToken(req: AuthenticatedRequest, res: Response) {
    const { deviceId, platform, pushToken } = req.body;
    const data = await UsersService.registerPushToken(
      req.user!.id,
      deviceId,
      platform,
      pushToken,
    );
    sendSuccess(res, data);
  }

  static async getConfig(_req: Request, res: Response) {
    const data = await UsersService.getAppConfig();
    sendSuccess(res, data);
  }

  static async listLanguages(_req: Request, res: Response) {
    const languages = await UsersService.listLanguages();
    sendSuccess(res, { languages });
  }

  static async acceptTerms(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.acceptTerms(req.user!.id, req.user!.gender);
    sendSuccess(res, data);
  }

  static async acknowledgeChannels(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.acknowledgeChannels(
      req.user!.id,
      req.user!.gender,
    );
    sendSuccess(res, data);
  }

  static async getPresetAvatars(req: Request, res: Response) {
    const host = req.get("host");
    const requestOrigin = host ? `${req.protocol}://${host}` : undefined;
    const avatars = UsersService.getPresetAvatars(requestOrigin);
    sendSuccess(res, { avatars });
  }

  static async requestPhoneChange(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.requestPhoneChange(
      req.user!.id,
      req.body.newPhone,
    );
    sendSuccess(res, data);
  }

  static async verifyPhoneChange(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.verifyPhoneChange(
      req.user!.id,
      req.body.newPhone,
      req.body.otp,
    );
    sendSuccess(res, data);
  }

  static async selfDelete(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.selfDeleteAccount(
      req.user!.id,
      req.body.confirmText,
      req.body.reason,
    );
    sendSuccess(res, data);
  }

  static async notifyOnline(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.notifyRecentMalesOnline(
      req.user!.id,
      req.user!.gender,
    );
    sendSuccess(res, data);
  }

  static async listNotifications(req: AuthenticatedRequest, res: Response) {
    const limit = parseInt(String(req.query.limit ?? "30"), 10) || 30;
    const notifications = await UsersService.listNotifications(
      req.user!.id,
      limit,
    );
    sendSuccess(res, { notifications });
  }

  static async markNotificationsRead(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.markNotificationsRead(req.user!.id);
    sendSuccess(res, data);
  }

  static async clearNotifications(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.clearNotifications(req.user!.id);
    sendSuccess(res, data);
  }

  static async discover(req: Request, res: Response) {
    const data = await UsersService.discoverCompanions({
      limit: parseInt(String(req.query.limit ?? "20"), 10) || 20,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
      search: req.query.search as string | undefined,
      language: req.query.language as string | undefined,
      category: req.query.category as string | undefined,
    });
    sendSuccess(res, data);
  }

  static async setPresence(req: AuthenticatedRequest, res: Response) {
    const data = await UsersService.toggleOnlineStatus(
      req.user!.id,
      Boolean(req.body.isOnline),
    );
    sendSuccess(res, data);
  }

  static async toggleOnline(req: AuthenticatedRequest, res: Response) {
    if (typeof req.body.isOnline !== "boolean") {
      throw new AppError(
        400,
        "INVALID_PARAM",
        "isOnline must be a boolean (true or false).",
      );
    }
    const data = await UsersService.toggleOnlineStatus(
      req.user!.id,
      req.body.isOnline,
    );
    sendSuccess(res, data);
  }
}
