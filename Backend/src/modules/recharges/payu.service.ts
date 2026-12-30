import crypto from "node:crypto";
import { env } from "../../config/env.js";

export interface PayUCheckoutParams {
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
}

export class PayUService {
  static generateRequestHash(params: PayUCheckoutParams): string {
    const hashString = [
      env.PAYU_MERCHANT_KEY,
      params.txnid,
      params.amount,
      params.productinfo,
      params.firstname,
      params.email,
      params.udf1 ?? "",
      params.udf2 ?? "",
      params.udf3 ?? "",
      params.udf4 ?? "",
      params.udf5 ?? "",
      "",
      "",
      "",
      "",
      "",
      env.PAYU_MERCHANT_SALT,
    ].join("|");

    return crypto.createHash("sha512").update(hashString).digest("hex");
  }

  static verifyCallbackHash(payload: Record<string, string | undefined>): boolean {
    const receivedHash = payload.hash;
    if (!receivedHash) return false;

    const parts = [
      env.PAYU_MERCHANT_SALT,
      payload.status ?? "",
      "",
      "",
      "",
      "",
      "",
      payload.udf5 ?? "",
      payload.udf4 ?? "",
      payload.udf3 ?? "",
      payload.udf2 ?? "",
      payload.udf1 ?? "",
      payload.email ?? "",
      payload.firstname ?? "",
      payload.productinfo ?? "",
      payload.amount ?? "",
      payload.txnid ?? "",
      env.PAYU_MERCHANT_KEY,
    ];

    if (payload.additionalCharges) {
      parts.unshift(payload.additionalCharges);
    }

    const expectedHash = crypto
      .createHash("sha512")
      .update(parts.join("|"))
      .digest("hex");

    return expectedHash.toLowerCase() === receivedHash.toLowerCase();
  }
}
