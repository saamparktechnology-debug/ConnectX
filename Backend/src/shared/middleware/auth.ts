import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken, type AccessTokenPayload } from "../jwt.js";
import { AppError } from "../errors.js";
import { prisma } from "../../config/prisma.js";

export interface AuthenticatedRequest extends Request {
  user?: AccessTokenPayload;
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authorization token.");
    }

    const token = header.slice(7).trim();
    const payload = verifyAccessToken(token);

    if (payload.role !== "user") {
      throw new AppError(403, "FORBIDDEN", "User access token required.");
    }

    const user = await prisma.user.findFirst({
      where: { id: payload.id, deletedAt: null },
      select: { id: true, accountState: true },
    });

    if (!user) {
      throw new AppError(401, "USER_NOT_FOUND", "Account no longer exists.");
    }
    if (user.accountState === "suspended" || user.accountState === "banned") {
      throw new AppError(403, "ACCOUNT_SUSPENDED", "Your account is currently suspended.");
    }
    if (user.accountState === "deactivated") {
      throw new AppError(403, "ACCOUNT_DEACTIVATED", "Your account has been deactivated.");
    }

    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, "INVALID_TOKEN", "Invalid or expired access token."));
  }
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError(401, "UNAUTHORIZED", "Missing or invalid admin token.");
    }

    const token = header.slice(7).trim();
    const payload = verifyAccessToken(token);

    if (payload.role !== "admin") {
      throw new AppError(403, "FORBIDDEN", "Admin privileges required.");
    }

    const admin = await prisma.admin.findUnique({
      where: { id: payload.id },
      select: { id: true, isActive: true, role: true },
    });

    if (!admin || !admin.isActive) {
      throw new AppError(403, "ADMIN_INACTIVE", "Admin account is inactive or missing.");
    }

    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, "INVALID_TOKEN", "Invalid or expired admin token."));
  }
}
