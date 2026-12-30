import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { AppError } from "./errors.js";

export class SmsService {
  static async sendOtp(phone: string, otp: string): Promise<void> {
    if (env.SMS_PROVIDER === "startmessaging") {
      await this.sendViaStartMessaging(phone, otp);
      return;
    }

    logger.info({ phone, otp }, "[SMS Console] OTP dispatched");
  }

  private static async sendViaStartMessaging(
    phone: string,
    otp: string,
  ): Promise<void> {
    if (!env.STARTMESSAGING_API_KEY || !env.STARTMESSAGING_TEMPLATE_ID) {
      throw new AppError(
        500,
        "SMS_CONFIG_MISSING",
        "StartMessaging API key or template ID is not configured.",
      );
    }

    const apiUrl =
      env.STARTMESSAGING_API_URL || "https://api.startmessaging.com/otp/send";
    const orderId = `otp_${Date.now()}`;
    const payload = {
      orderId,
      phoneNumber: phone,
      variables: {
        otp,
        appName: env.STARTMESSAGING_APP_NAME,
        expiry: String(env.STARTMESSAGING_OTP_EXPIRY_MINUTES),
      },
      templateId: env.STARTMESSAGING_TEMPLATE_ID,
    };

    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": env.STARTMESSAGING_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      logger.error(
        { status: res.status, body: text, phone },
        "[StartMessaging] Failed to send OTP",
      );
      throw new AppError(
        502,
        "SMS_DISPATCH_FAILED",
        "Failed to deliver OTP SMS. Please try again.",
      );
    }

    logger.info({ phone, orderId }, "[StartMessaging] OTP SMS sent");
  }
}
