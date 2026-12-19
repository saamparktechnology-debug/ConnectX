import { env } from "../config/env.js";
import { AppError } from "../middleware/error.middleware.js";
import { logger } from "../utils/logger.util.js";

export class SmsService {
  public static async dispatchOtp(phone: string, otp: string): Promise<void> {
    const provider = env.SMS_PROVIDER;

    if (provider === "mock") {
      logger.info(
        `\n======================================================\n` +
          `[MOCK SMS GATEWAY]\n` +
          `Phone Number : ${phone}\n` +
          `OTP Code     : ${otp}\n` +
          `Expiry       : ${env.STARTMESSAGING_OTP_EXPIRY_MINUTES} Minutes\n` +
          `======================================================\n`,
      );
      return;
    }

    if (provider === "startmessaging") {
      if (!env.STARTMESSAGING_API_KEY || !env.STARTMESSAGING_TEMPLATE_ID) {
        logger.error("[sms] Missing StartMessaging credentials");
        throw new AppError(
          500,
          "SMS_CONFIG_ERROR",
          "SMS service is not configured.",
        );
      }

      if (!env.STARTMESSAGING_API_URL) {
        logger.error("[sms] Missing STARTMESSAGING_API_URL");
        throw new AppError(
          500,
          "SMS_CONFIG_ERROR",
          "SMS endpoint URL is not configured.",
        );
      }

      // Confirm exact header name and JSON payload fields with your StartMessaging API docs
      const res = await fetch(env.STARTMESSAGING_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": env.STARTMESSAGING_API_KEY,
        },
        body: JSON.stringify({
          orderId: `otp_${Date.now()}`,
          phoneNumber: phone,
          variables: {
            otp,
            appName: env.STARTMESSAGING_APP_NAME,
            expiry: String(env.STARTMESSAGING_OTP_EXPIRY_MINUTES),
          },
          templateId: env.STARTMESSAGING_TEMPLATE_ID,
        }),
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        logger.error(
          { status: res.status, errorText, phone },
          "[sms] StartMessaging dispatch failed",
        );
        throw new AppError(
          502,
          "SMS_DISPATCH_FAILED",
          "Failed to send OTP. Please try again.",
        );
      }

      logger.info({ phone, provider }, "[sms] OTP dispatched successfully");
      return;
    }

    logger.warn({ phone, provider }, "[sms] provider not implemented");
    throw new AppError(
      500,
      "SMS_PROVIDER_UNSUPPORTED",
      "Configured SMS provider is not implemented.",
    );
  }
}
