import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { CryptoUtil } from "../../shared/crypto.js";
import { SmsService } from "../../shared/sms.js";
import {
  signAccessToken,
  signOnboardingToken,
  verifyOnboardingToken,
} from "../../shared/jwt.js";
import { WalletService } from "../wallet/wallet.service.js";
import { logger } from "../../shared/logger.js";

const DEV_STATIC_OTP = "123456";
const OTP_EXPIRY_MINUTES = 5;
const JOINING_BONUS_INR = 3.0;

function isDevelopmentMode(): boolean {
  return env.NODE_ENV !== "production";
}

function generatePublicId(num: number): string {
  return `CX${String(num).padStart(6, "0")}`;
}

export class AuthService {
  static async sendOtp(phone: string) {
    if (isDevelopmentMode()) {
      logger.info(
        { phone },
        "[Auth][DEV] Skipping SMS dispatch; static OTP 123456 active",
      );
      return {
        message: "Development mode: use static OTP 123456 (SMS not sent).",
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        debugOtp: DEV_STATIC_OTP,
      };
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const codeHash = CryptoUtil.sha256(otp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.otpCode.create({
      data: {
        phone,
        codeHash,
        expiresAt,
      },
    });

    await SmsService.sendOtp(phone, otp);

    return {
      message: "OTP sent successfully.",
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    };
  }

  static async verifyOtpCode(phone: string, otp: string): Promise<void> {
    if (isDevelopmentMode()) {
      if (otp !== DEV_STATIC_OTP) {
        throw new AppError(
          400,
          "INVALID_OTP",
          "Invalid OTP. In development mode, use static OTP 123456.",
        );
      }
      return;
    }

    const record = await prisma.otpCode.findFirst({
      where: {
        phone,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { id: "desc" },
    });

    if (!record) {
      throw new AppError(
        400,
        "OTP_EXPIRED_OR_INVALID",
        "No active OTP found for this phone number.",
      );
    }

    if (record.attempts >= 5) {
      throw new AppError(
        429,
        "TOO_MANY_ATTEMPTS",
        "Maximum OTP verification attempts exceeded. Please request a new code.",
      );
    }

    const computedHash = CryptoUtil.sha256(otp);
    if (computedHash !== record.codeHash) {
      await prisma.otpCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppError(400, "INVALID_OTP", "Incorrect OTP.");
    }

    await prisma.otpCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }

  private static async issueUserSession(
    user: {
      id: number;
      uuid: string;
      publicId: string | null;
      phone: string;
      gender: "male" | "female";
      nickname: string;
      avatarUrl: string | null;
      primaryLanguage: string | null;
      birthYear: number | null;
      verificationStatus: string;
      accountState: string;
      isOnline: boolean;
      walletBalance: Prisma.Decimal;
      onboardingCompletedAt: Date | null;
      termsAcceptedAt: Date | null;
      channelsAcknowledgedAt: Date | null;
      createdAt: Date;
    },
    deviceId: string,
    existingFamilyId?: string,
  ) {
    const accessToken = signAccessToken({
      id: user.id,
      uuid: user.uuid,
      role: "user",
      gender: user.gender,
    });

    const rawRefresh = CryptoUtil.randomToken(48);
    const tokenHash = CryptoUtil.sha256(rawRefresh);
    const familyId = existingFamilyId ?? uuidv4();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    await prisma.authRefreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId,
        deviceId,
        expiresAt,
      },
    });

    return {
      onboardingRequired: false,
      onboardingToken: null,
      accessToken,
      refreshToken: rawRefresh,
      user: {
        id: user.id,
        uuid: user.uuid,
        publicId: user.publicId,
        phone: user.phone,
        gender: user.gender,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        primaryLanguage: user.primaryLanguage,
        birthYear: user.birthYear,
        verificationStatus: user.verificationStatus,
        accountState: user.accountState,
        isOnline: user.isOnline,
        walletBalance: user.walletBalance.toFixed(2),
        onboardingCompleted: Boolean(user.onboardingCompletedAt),
        termsAcceptedAt: user.termsAcceptedAt
          ? user.termsAcceptedAt.toISOString()
          : null,
        channelsAcknowledgedAt: user.channelsAcknowledgedAt
          ? user.channelsAcknowledgedAt.toISOString()
          : null,
        createdAt: user.createdAt ? user.createdAt.toISOString() : null,
      },
    };
  }

  static async verifyOtp(phone: string, otp: string, deviceId = "unknown-device") {
    await this.verifyOtpCode(phone, otp);

    const existingUser = await prisma.user.findFirst({
      where: { phone, deletedAt: null },
    });

    if (!existingUser) {
      const onboardingToken = signOnboardingToken(phone, deviceId);
      return {
        onboardingRequired: true,
        onboardingToken,
        accessToken: null,
        refreshToken: null,
        user: null,
      };
    }

    if (
      existingUser.accountState === "suspended" ||
      existingUser.accountState === "banned"
    ) {
      throw new AppError(
        403,
        "ACCOUNT_SUSPENDED",
        existingUser.suspensionReason || "Your account is suspended.",
      );
    }

    if (existingUser.accountState === "deactivated") {
      throw new AppError(
        403,
        "ACCOUNT_DEACTIVATED",
        "Your account has been deactivated.",
      );
    }

    await prisma.user.update({
      where: { id: existingUser.id },
      data: { lastSeenAt: new Date() },
    });

    return this.issueUserSession(existingUser, deviceId);
  }

  static async completeSignup(
    onboardingToken: string,
    profile: {
      gender: "male" | "female";
      nickname: string;
      birthYear?: number | null;
      avatarUrl?: string | null;
    },
  ) {
    let payload: { phone: string; deviceId: string; purpose: "onboarding" };
    try {
      payload = verifyOnboardingToken(onboardingToken);
    } catch {
      throw new AppError(
        401,
        "INVALID_ONBOARDING_TOKEN",
        "Onboarding session expired. Please verify your phone again.",
      );
    }

    const existing = await prisma.user.findFirst({
      where: { phone: payload.phone, deletedAt: null },
    });
    if (existing) {
      return this.issueUserSession(existing, payload.deviceId);
    }

    const createdUser = await prisma.$transaction(async (tx) => {
      const seq = await tx.userIdSequence.upsert({
        where: { id: 1 },
        update: { nextNumber: { increment: 1 } },
        create: { id: 1, nextNumber: 2 },
      });

      // If newly created with nextNumber=2, the allocated number is 1;
      // if incremented, nextNumber is the new value so allocated is nextNumber - 1
      const allocatedNumber = Math.max(1, seq.nextNumber - 1);
      const publicId = generatePublicId(allocatedNumber);
      const userUuid = uuidv4();

      const user = await tx.user.create({
        data: {
          uuid: userUuid,
          publicId,
          phone: payload.phone,
          gender: profile.gender,
          nickname: profile.nickname.trim(),
          birthYear: profile.birthYear ?? null,
          avatarUrl: profile.avatarUrl ?? null,
          verificationStatus: profile.gender === "male" ? "approved" : "unverified",
          accountState: "active",
          walletBalance: new Prisma.Decimal("0.00"),
          lastSeenAt: new Date(),
        },
      });

      // Credit ₹3.00 Joining Bonus atomically via ledger (male users only)
      if (profile.gender === "male") {
        await WalletService.mutateBalance(tx, {
          userId: user.id,
          type: "promotion",
          direction: "credit",
          amount: JOINING_BONUS_INR,
          referenceType: "promotion",
          referenceId: user.id,
          idempotencyKey: `joining_bonus:user:${user.id}`,
          metadata: {
            reason: "joining_bonus",
            amount: JOINING_BONUS_INR.toFixed(2),
          },
        });
      }

      const refreshed = await tx.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      return refreshed;
    });

    return this.issueUserSession(createdUser, payload.deviceId);
  }

  static async refreshAccessToken(rawRefreshToken: string) {
    if (!rawRefreshToken) {
      throw new AppError(400, "MISSING_REFRESH_TOKEN", "Refresh token required.");
    }

    const tokenHash = CryptoUtil.sha256(rawRefreshToken);
    const existing = await prisma.authRefreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new AppError(401, "INVALID_REFRESH_TOKEN", "Invalid refresh token.");
    }

    if (existing.revokedAt) {
      // Token reuse detected — revoke entire family
      await prisma.authRefreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new AppError(
        401,
        "REFRESH_TOKEN_REUSED",
        "Session invalidated due to token reuse. Please log in again.",
      );
    }

    if (existing.expiresAt <= new Date()) {
      throw new AppError(401, "REFRESH_TOKEN_EXPIRED", "Refresh token expired.");
    }

    if (
      existing.user.deletedAt ||
      existing.user.accountState === "suspended" ||
      existing.user.accountState === "banned" ||
      existing.user.accountState === "deactivated"
    ) {
      throw new AppError(403, "ACCOUNT_INACTIVE", "Account is not active.");
    }

    await prisma.authRefreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.issueUserSession(
      existing.user,
      existing.deviceId,
      existing.familyId,
    );
  }

  static async logout(rawRefreshToken?: string) {
    if (rawRefreshToken) {
      const hash = CryptoUtil.sha256(rawRefreshToken);
      await prisma.authRefreshToken.updateMany({
        where: { tokenHash: hash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true };
  }

  static async adminLogin(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const admin = await prisma.admin.findUnique({
      where: { email: normalizedEmail },
    });

    if (!admin || !admin.isActive) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    await prisma.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccessToken({
      id: admin.id,
      uuid: admin.uuid,
      role: "admin",
      adminRole: admin.role,
    });

    const rawRefresh = CryptoUtil.randomToken(48);
    await prisma.adminRefreshToken.create({
      data: {
        adminId: admin.id,
        tokenHash: CryptoUtil.sha256(rawRefresh),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefresh,
      admin: {
        id: admin.id,
        uuid: admin.uuid,
        email: admin.email,
        role: admin.role,
      },
    };
  }

  static async requestAdminPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const admin = await prisma.admin.findUnique({
      where: { email: normalizedEmail },
    });

    if (!admin || !admin.isActive) {
      return { message: "If an account exists, a reset token has been generated." };
    }

    const rawToken = CryptoUtil.randomToken(24);
    const tokenHash = CryptoUtil.sha256(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.adminPasswordReset.create({
      data: {
        adminId: admin.id,
        tokenHash,
        expiresAt,
      },
    });

    logger.info({ email: normalizedEmail }, "[AdminAuth] Password reset generated");
    return {
      message: "Password reset token generated.",
      ...(isDevelopmentMode() ? { debugResetToken: rawToken } : {}),
    };
  }

  static async resetAdminPassword(
    email: string,
    token: string,
    newPassword: string,
  ) {
    if (!newPassword || newPassword.length < 8) {
      throw new AppError(
        400,
        "WEAK_PASSWORD",
        "New password must be at least 8 characters.",
      );
    }

    const admin = await prisma.admin.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!admin) {
      throw new AppError(400, "INVALID_RESET", "Invalid email or reset token.");
    }

    const tokenHash = CryptoUtil.sha256(token);
    const record = await prisma.adminPasswordReset.findFirst({
      where: {
        adminId: admin.id,
        tokenHash,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { id: "desc" },
    });

    if (!record) {
      throw new AppError(400, "INVALID_RESET", "Invalid or expired reset token.");
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await prisma.$transaction([
      prisma.admin.update({
        where: { id: admin.id },
        data: { passwordHash },
      }),
      prisma.adminPasswordReset.update({
        where: { id: record.id },
        data: { consumedAt: new Date() },
      }),
      prisma.adminRefreshToken.updateMany({
        where: { adminId: admin.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  static async changeAdminPassword(
    adminId: number,
    oldPassword: string,
    newPassword: string,
  ) {
    if (!newPassword || newPassword.length < 8) {
      throw new AppError(
        400,
        "WEAK_PASSWORD",
        "New password must be at least 8 characters.",
      );
    }

    const admin = await prisma.admin.findUnique({ where: { id: adminId } });
    if (!admin) {
      throw new AppError(404, "ADMIN_NOT_FOUND", "Admin not found.");
    }

    const valid = await bcrypt.compare(oldPassword, admin.passwordHash);
    if (!valid) {
      throw new AppError(400, "INVALID_PASSWORD", "Current password is incorrect.");
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.admin.update({
      where: { id: adminId },
      data: { passwordHash },
    });
  }
}
