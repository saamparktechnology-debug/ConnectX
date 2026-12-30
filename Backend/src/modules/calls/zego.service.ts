import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";

export class ZegoCloudService {
  static generateRoomToken(userId: string, effectiveSeconds = 3600): string {
    const appId = env.ZEGO_APP_ID;
    const secret = env.ZEGO_SERVER_SECRET;

    if (!appId || !secret || secret.length !== 32) {
      throw new AppError(
        500,
        "ZEGO_CONFIG_INVALID",
        "ZegoCloud App ID or 32-character server secret is not configured.",
      );
    }

    const ctime = Math.floor(Date.now() / 1000);
    const expire = ctime + effectiveSeconds;
    const nonce = crypto.randomInt(-2147483648, 2147483647);

    const payloadJson = JSON.stringify({
      app_id: appId,
      user_id: userId,
      nonce,
      ctime,
      expire,
      payload: "",
    });

    const ivStr = crypto.randomBytes(8).toString("hex"); // 16 ASCII chars
    const key = Buffer.from(secret, "utf8");
    const iv = Buffer.from(ivStr, "utf8");

    const cipher = crypto.createCipheriv("aes-256-cbc", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(payloadJson, "utf8"),
      cipher.final(),
    ]);

    const expireBuf = Buffer.alloc(8);
    expireBuf.writeBigInt64BE(BigInt(expire), 0);

    const ivLenBuf = Buffer.alloc(2);
    ivLenBuf.writeUInt16BE(iv.length, 0);

    const encLenBuf = Buffer.alloc(2);
    encLenBuf.writeUInt16BE(encrypted.length, 0);

    const packed = Buffer.concat([
      expireBuf,
      ivLenBuf,
      iv,
      encLenBuf,
      encrypted,
    ]);

    return "04" + packed.toString("base64");
  }
}
