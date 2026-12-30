import { prisma } from "../config/prisma.js";
import { logger } from "./logger.js";

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  channelId?: string;
  priority?: "default" | "normal" | "high";
}

export class PushService {
  static async sendToUser(userId: number, payload: PushPayload): Promise<void> {
    try {
      const devices = await prisma.userDevice.findMany({
        where: {
          userId,
          pushEnabled: true,
          pushToken: { not: null },
        },
        select: { pushToken: true },
      });

      const tokens = devices
        .map((d) => d.pushToken)
        .filter((t): t is string => Boolean(t && t.startsWith("ExponentPushToken")));

      if (tokens.length === 0) return;

      const messages = tokens.map((to) => ({
        to,
        sound: "default",
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
        channelId: payload.channelId ?? "default",
        priority: payload.priority ?? "high",
      }));

      const res = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(messages),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        logger.warn({ userId, status: res.status, text }, "[Push] Expo push error");
      }
    } catch (err) {
      logger.warn({ err, userId }, "[Push] Failed sending notification");
    }
  }
}
