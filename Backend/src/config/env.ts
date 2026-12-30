// src/config/env.ts
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

// Support existing DB_* env vars by assembling DATABASE_URL automatically if unset
if (
  !process.env.DATABASE_URL &&
  process.env.DB_HOST &&
  process.env.DB_USER &&
  process.env.DB_NAME
) {
  const user = encodeURIComponent(process.env.DB_USER);
  const pass = encodeURIComponent(process.env.DB_PASSWORD ?? "");
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT || "3306";
  const db = process.env.DB_NAME;
  process.env.DATABASE_URL = `mysql://${user}:${pass}@${host}:${port}/${db}`;
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z
    .string()
    .default("5001")
    .transform((v) => parseInt(v, 10)),
  PUBLIC_BASE_URL: z.string().url().optional(),

  DATABASE_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ENCRYPTION_MASTER_KEY: z.string().length(64),

  PAYU_MERCHANT_KEY: z.string().min(1),
  PAYU_MERCHANT_SALT: z.string().min(1),
  PAYU_ENV: z.enum(["test", "production"]).default("test"),
  PAYU_SUCCESS_URL: z.string().url(),
  PAYU_FAILURE_URL: z.string().url(),
  PAYU_BASE_URL: z.string().url(),

  ZEGO_APP_ID: z.string().transform((v) => parseInt(v, 10)),
  ZEGO_SERVER_SECRET: z.string().min(32),

  ALLOWED_ORIGINS: z.string().default("*"),

  SMS_PROVIDER: z
    .enum(["mock", "startmessaging", "msg91", "twilio"])
    .default("mock"),
  STARTMESSAGING_API_KEY: z.string().optional(),
  STARTMESSAGING_TEMPLATE_ID: z.string().optional(),
  STARTMESSAGING_APP_NAME: z.string().default("ConnectX24"),
  STARTMESSAGING_OTP_EXPIRY_MINUTES: z
    .string()
    .default("5")
    .transform((v) => parseInt(v, 10)),
  STARTMESSAGING_API_URL: z.string().url().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    "Invalid environment variables configuration:",
    parsed.error.format(),
  );
  process.exit(1);
}

export const env = parsed.data;
