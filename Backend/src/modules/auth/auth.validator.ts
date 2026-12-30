import { z } from "zod";

export const SendOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, "Provide a valid E.164 phone number (e.g. +919876543210)."),
});

export const VerifyOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, "Provide a valid E.164 phone number."),
  otp: z.string().trim().length(6, "OTP must be 6 digits."),
  deviceId: z.string().trim().min(1).max(128).optional().default("unknown-device"),
});

export const CompleteSignupSchema = z.object({
  onboardingToken: z.string().min(1, "Onboarding token required."),
  gender: z.enum(["male", "female"]),
  nickname: z.string().trim().min(2, "Nickname must be 2–64 characters.").max(64),
  birthYear: z.number().int().min(1940).max(2015).nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required."),
});

export const AdminLoginSchema = z.object({
  email: z.string().trim().email("Valid admin email is required."),
  password: z.string().min(1, "Password is required."),
});
