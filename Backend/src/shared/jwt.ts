// src/shared/jwt.ts
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export interface AccessTokenPayload {
  id: number;
  uuid: string;
  phone?: string;
  email?: string;
  gender?: "male" | "female";
  role: "user" | "admin";
  adminRole?: string;
}

export type AuthenticatedUser = AccessTokenPayload;

export interface OnboardingTokenPayload {
  typ: "onboarding";
  purpose: "onboarding";
  phone: string;
  deviceId: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const expiresIn = payload.role === "admin" ? "4h" : "15m";
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn });
}

export function signUserAccessToken(user: {
  id: number;
  uuid: string;
  phone: string;
  gender: "male" | "female";
}): string {
  return signAccessToken({
    id: user.id,
    uuid: user.uuid,
    phone: user.phone,
    gender: user.gender,
    role: "user",
  });
}

export function signAdminAccessToken(admin: {
  id: number;
  uuid: string;
  email: string;
  role?: string;
}): string {
  return signAccessToken({
    id: admin.id,
    uuid: admin.uuid,
    email: admin.email,
    role: "admin",
    adminRole: admin.role,
  });
}

export function signOnboardingToken(phone: string, deviceId: string): string {
  return jwt.sign(
    { typ: "onboarding", purpose: "onboarding", phone, deviceId },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "30m" },
  );
}

export function verifyAccessToken<T = AccessTokenPayload>(token: string): T {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as T;
}

export function verifyOnboardingToken(token: string): OnboardingTokenPayload {
  const decoded = jwt.verify(
    token,
    env.JWT_ACCESS_SECRET,
  ) as OnboardingTokenPayload;
  if (decoded.typ !== "onboarding" && decoded.purpose !== "onboarding") {
    throw new Error("Invalid onboarding token");
  }
  return decoded;
}
