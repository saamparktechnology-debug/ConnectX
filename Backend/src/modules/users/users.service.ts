import fs from "node:fs";
import path from "node:path";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { CryptoUtil } from "../../shared/crypto.js";
import { PromotionsService } from "../promotions/promotions.service.js";
import { AuthService } from "../auth/auth.service.js";
import { emitToUser } from "../../socket/socket.server.js";

const PRESET_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function hasImageFiles(dir: string): boolean {
  if (!fs.existsSync(dir)) return false;
  return fs
    .readdirSync(dir)
    .some((f) => PRESET_EXTS.has(path.extname(f).toLowerCase()));
}

function getPresetAvatarsDir(): { dir: string; routeSegment: string } {
  const pluralDir = path.resolve(process.cwd(), "uploads", "presets");
  const singularDir = path.resolve(process.cwd(), "uploads", "preset");
  if (hasImageFiles(pluralDir)) {
    return { dir: pluralDir, routeSegment: "presets" };
  }
  if (hasImageFiles(singularDir)) {
    return { dir: singularDir, routeSegment: "preset" };
  }
  if (!fs.existsSync(pluralDir)) {
    fs.mkdirSync(pluralDir, { recursive: true });
  }
  return { dir: pluralDir, routeSegment: "presets" };
}

export class UsersService {
  static async completeOnboarding(
    userId: number,
    gender: string | undefined,
    body: {
      realName?: string;
      idNumber?: string;
      idName?: string;
      birthYear?: number | string;
      primaryLanguage?: string;
      avatarUrl?: string | null;
    },
  ) {
    if (!body.birthYear) {
      throw new AppError(400, "BIRTH_YEAR_REQUIRED", "Birth year is required.");
    }
    if (!body.primaryLanguage) {
      throw new AppError(
        400,
        "PRIMARY_LANGUAGE_REQUIRED",
        "Primary language is required.",
      );
    }

    const encryptedId = CryptoUtil.encryptAES256GCM(body.idNumber ?? "");

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          realName: body.realName ?? "",
          idNumber: new Uint8Array(encryptedId),
          idNumberKeyId: "v1",
          idName: body.idName ?? "",
          birthYear: parseInt(String(body.birthYear), 10),
          primaryLanguage: body.primaryLanguage,
          ...(body.avatarUrl !== undefined
            ? { avatarUrl: body.avatarUrl }
            : {}),
          onboardingCompletedAt: new Date(),
        },
      });

      await PromotionsService.evaluateOnboardingPromotions(tx, userId, gender);
    });

    return { status: "onboarding_completed" };
  }

  static async getMe(userId: number) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    let rejectionReason: string | null = null;
    let rejectionNote: string | null = null;

    if (user.verificationStatus === "rejected") {
      const latestRej = await prisma.verificationSubmission.findFirst({
        where: { userId: user.id, status: "rejected" },
        orderBy: { id: "desc" },
        select: { rejectionReasonCode: true, rejectionReasonNote: true },
      });
      if (latestRej) {
        rejectionReason = latestRej.rejectionReasonCode ?? null;
        rejectionNote = latestRej.rejectionReasonNote ?? null;
      }
    }

    return {
      id: user.id,
      uuid: user.uuid,
      publicId: user.publicId,
      phone: user.phone,
      gender: user.gender,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      primaryLanguage: user.primaryLanguage,
      verificationStatus: user.verificationStatus,
      verificationRejectionReason: rejectionReason,
      verificationRejectionNote: rejectionNote,
      accountState: user.accountState,
      isOnline: user.isOnline,
      walletBalance: user.walletBalance.toFixed(2),
      onboardingCompleted: Boolean(user.onboardingCompletedAt),
      birthYear: user.birthYear,
      termsAcceptedAt: user.termsAcceptedAt,
      channelsAcknowledgedAt: user.channelsAcknowledgedAt,
      createdAt: user.createdAt,
    };
  }

  static async updateMe(
    userId: number,
    body: {
      nickname?: string;
      avatarUrl?: string | null;
      primaryLanguage?: string;
    },
  ) {
    const data: Record<string, unknown> = {};

    if (typeof body.nickname === "string") {
      const trimmed = body.nickname.trim();
      if (trimmed.length < 2 || trimmed.length > 64) {
        throw new AppError(
          400,
          "INVALID_NICKNAME",
          "Nickname must be 2–64 characters.",
        );
      }
      data.nickname = trimmed;
    }

    if (typeof body.avatarUrl === "string" || body.avatarUrl === null) {
      if (
        body.avatarUrl !== null &&
        !body.avatarUrl.includes("/uploads/preset/") &&
        !body.avatarUrl.includes("/uploads/presets/")
      ) {
        throw new AppError(
          400,
          "INVALID_AVATAR_URL",
          "Only preset avatars are allowed.",
        );
      }
      data.avatarUrl = body.avatarUrl;
    }

    if (typeof body.primaryLanguage === "string") {
      const lang = await prisma.language.findFirst({
        where: { code: body.primaryLanguage, isActive: true },
        select: { code: true },
      });
      if (!lang) {
        throw new AppError(
          400,
          "INVALID_LANGUAGE",
          `Language '${body.primaryLanguage}' is not supported.`,
        );
      }
      data.primaryLanguage = body.primaryLanguage;
    }

    if (Object.keys(data).length === 0) {
      throw new AppError(400, "NO_UPDATES", "No valid fields to update.");
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data,
      select: { nickname: true, avatarUrl: true, primaryLanguage: true },
    });

    return updated;
  }

  static async updateAvatarUrl(userId: number, avatarUrl: string) {
    await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
    });
    return avatarUrl;
  }

  static async registerPushToken(
    userId: number,
    deviceId: string,
    platform: string,
    pushToken: string,
  ) {
    if (!deviceId || !platform || !pushToken) {
      throw new AppError(
        400,
        "MISSING_FIELDS",
        "deviceId, platform, pushToken required.",
      );
    }

    await prisma.userDevice.upsert({
      where: { userId_deviceId: { userId, deviceId } },
      update: {
        platform,
        pushToken,
        pushEnabled: true,
        lastActiveAt: new Date(),
      },
      create: {
        userId,
        deviceId,
        platform,
        pushToken,
        pushEnabled: true,
        lastActiveAt: new Date(),
      },
    });
    return { ok: true };
  }

  static async getAppConfig() {
    const rows = await prisma.appConfig.findMany();
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.configKey] = r.configValue;
    }
    return map;
  }

  static async listLanguages() {
    return prisma.language.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });
  }

  static async acceptTerms(userId: number, gender?: string) {
    if (gender !== "female") {
      throw new AppError(403, "FORBIDDEN", "Only companions.");
    }
    await prisma.user.updateMany({
      where: { id: userId, termsAcceptedAt: null },
      data: { termsAcceptedAt: new Date() },
    });
    return { ok: true };
  }

  static async acknowledgeChannels(userId: number, gender?: string) {
    if (gender !== "female") {
      throw new AppError(403, "FORBIDDEN", "Only companions.");
    }
    await prisma.user.updateMany({
      where: { id: userId, channelsAcknowledgedAt: null },
      data: { channelsAcknowledgedAt: new Date() },
    });
    return { ok: true };
  }

  static getPresetAvatars(requestOrigin?: string) {
    const { dir, routeSegment } = getPresetAvatarsDir();
    const configured = env.PUBLIC_BASE_URL?.trim();
    const isLocalConfigured =
      !configured ||
      configured.includes("localhost") ||
      configured.includes("127.0.0.1");
    const publicBase = (
      !isLocalConfigured
        ? configured!
        : requestOrigin || configured || `http://localhost:${env.PORT}`
    ).replace(/\/+$/, "");
    const files = fs
      .readdirSync(dir)
      .filter((f) => PRESET_EXTS.has(path.extname(f).toLowerCase()))
      .sort();

    return files.map((filename) => {
      const baseName = path.parse(filename).name;
      const label = baseName
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id: baseName,
        filename,
        label,
        url: `${publicBase}/uploads/${routeSegment}/${encodeURIComponent(filename)}`,
      };
    });
  }

  static async requestPhoneChange(userId: number, newPhone: string) {
    if (!newPhone || !/^\+[1-9]\d{7,14}$/.test(newPhone)) {
      throw new AppError(
        400,
        "INVALID_PHONE",
        "Provide a valid E.164 phone number.",
      );
    }

    const existing = await prisma.user.findFirst({
      where: { phone: newPhone, deletedAt: null },
    });
    if (existing && existing.id !== userId) {
      throw new AppError(
        409,
        "PHONE_TAKEN",
        "This phone number is already registered to another account.",
      );
    }

    return AuthService.sendOtp(newPhone);
  }

  static async verifyPhoneChange(
    userId: number,
    newPhone: string,
    otp: string,
  ) {
    if (!newPhone || !otp || otp.length !== 6) {
      throw new AppError(
        400,
        "INVALID_INPUT",
        "Phone and 6-digit OTP are required.",
      );
    }

    await AuthService.verifyOtpCode(newPhone, otp);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { phone: newPhone, deletedAt: null },
      });
      if (existing && existing.id !== userId) {
        throw new AppError(
          409,
          "PHONE_TAKEN",
          "This phone number is already registered.",
        );
      }

      await tx.user.update({
        where: { id: userId },
        data: { phone: newPhone },
      });

      await tx.authRefreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { phone: newPhone, forceLogout: true };
  }

  static async selfDeleteAccount(
    userId: number,
    confirmText: string,
    reason?: string,
  ) {
    if (confirmText !== "DELETE") {
      throw new AppError(
        400,
        "CONFIRMATION_REQUIRED",
        'Type "DELETE" to confirm account deletion.',
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          deletedAt: new Date(),
          accountState: "deactivated",
          isOnline: false,
          suspensionReason: reason
            ? `Self-deleted: ${String(reason).slice(0, 200)}`
            : "Self-deleted",
        },
      });

      await tx.authRefreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.withdrawal.updateMany({
        where: { userId, status: "pending" },
        data: {
          status: "rejected",
          processedAt: new Date(),
          adminNote: "Auto-cancelled: user deleted account",
        },
      });
    });

    return { deleted: true };
  }

  static async notifyRecentMalesOnline(userId: number, gender?: string) {
    if (gender !== "female") {
      throw new AppError(403, "FORBIDDEN", "Only companions can notify.");
    }

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    const recent = await prisma.userNotification.findFirst({
      where: { senderId: userId, createdAt: { gt: fiveMinAgo } },
      select: { id: true },
    });
    if (recent) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        "You can notify once every 5 minutes.",
      );
    }

    const recentCalls = await prisma.callHistory.findMany({
      where: { OR: [{ callerId: userId }, { receiverId: userId }] },
      orderBy: { startTime: "desc" },
      take: 60,
      select: { callerId: true, receiverId: true },
    });

    const candidateIds = Array.from(
      new Set(
        recentCalls.map((c) =>
          c.callerId === userId ? c.receiverId : c.callerId,
        ),
      ),
    ).slice(0, 20);

    if (candidateIds.length === 0) {
      return { sent: 0 };
    }

    const validMales = await prisma.user.findMany({
      where: {
        id: { in: candidateIds },
        gender: "male",
        deletedAt: null,
      },
      select: { id: true },
    });

    if (validMales.length === 0) {
      return { sent: 0 };
    }

    const message = "I'm online now";
    await prisma.userNotification.createMany({
      data: validMales.map((m) => ({
        recipientId: m.id,
        senderId: userId,
        type: "female_online",
        message,
      })),
    });

    for (const m of validMales) {
      emitToUser(m.id, "notification:new", {
        type: "female_online",
        message,
        senderId: userId,
      });
    }

    return { sent: validMales.length };
  }

  static async listNotifications(userId: number, limit = 30) {
    const take = Math.min(Math.max(limit, 1), 100);
    const rows = await prisma.userNotification.findMany({
      where: { recipientId: userId },
      include: {
        sender: {
          select: {
            publicId: true,
            nickname: true,
            avatarUrl: true,
            isOnline: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take,
    });

    return rows.map((n) => ({
      id: n.id,
      type: n.type,
      message: n.message,
      read_at: n.readAt,
      created_at: n.createdAt,
      sender_id: n.senderId,
      sender_public_id: n.sender.publicId,
      sender_nickname: n.sender.nickname,
      sender_avatar: n.sender.avatarUrl,
      sender_online: n.sender.isOnline,
    }));
  }

  static async markNotificationsRead(userId: number) {
    await prisma.userNotification.updateMany({
      where: { recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  static async clearNotifications(userId: number) {
    await prisma.userNotification.deleteMany({
      where: { recipientId: userId },
    });
    return { ok: true };
  }

  static async discoverCompanions(params: {
    limit?: number;
    offset?: number;
    search?: string;
    language?: string;
    category?: string;
  }) {
    const take = Math.min(Math.max(params.limit || 20, 1), 100);
    const skip = Math.max(params.offset || 0, 0);
    const search = (params.search || "").trim();

    const where: Record<string, unknown> = {
      gender: "female",
      isOnline: true,
      verificationStatus: "approved",
      accountState: "active",
      deletedAt: null,
    };

    if (params.language?.trim()) {
      where.primaryLanguage = params.language.trim();
    }
    if (params.category?.trim() && params.category !== "all") {
      where.categoryTag = params.category.trim();
    }

    if (search) {
      const cleaned = search
        .toUpperCase()
        .replace(/^CX/, "")
        .replace(/^0+/, "");
      const isNumeric = /^\d+$/.test(cleaned);
      if (isNumeric) {
        const padded = `CX${cleaned.padStart(6, "0")}`;
        where.OR = [{ publicId: padded }, { nickname: { contains: search } }];
      } else {
        where.OR = [
          { publicId: { startsWith: search.toUpperCase() } },
          { nickname: { contains: search } },
        ];
      }
    }

    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          uuid: true,
          publicId: true,
          nickname: true,
          avatarUrl: true,
          primaryLanguage: true,
          categoryTag: true,
          isOnline: true,
          lastSeenAt: true,
        },
        orderBy: { lastSeenAt: "desc" },
        take,
        skip,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      females: rows.map((r) => ({
        id: r.id,
        uuid: r.uuid,
        public_id: r.publicId,
        nickname: r.nickname,
        avatar_url: r.avatarUrl,
        primary_language: r.primaryLanguage,
        category_tag: r.categoryTag,
        is_online: r.isOnline,
        last_seen_at: r.lastSeenAt,
      })),
      total,
      limit: take,
      offset: skip,
    };
  }

  static async toggleOnlineStatus(userId: number, isOnline: boolean) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, gender: true, verificationStatus: true },
    });

    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found.");
    }

    if (
      isOnline &&
      user.gender === "female" &&
      user.verificationStatus !== "approved"
    ) {
      throw new AppError(
        403,
        "KYC_NOT_APPROVED",
        "Voice verification must be approved before going online.",
      );
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        isOnline,
        lastSeenAt: new Date(),
      },
    });

    return { isOnline };
  }
}
