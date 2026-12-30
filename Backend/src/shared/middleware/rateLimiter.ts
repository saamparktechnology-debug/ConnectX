import rateLimit from "express-rate-limit";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../../config/prisma.js";
import type { AuthenticatedRequest } from "./auth.js";

function rateLimitHandler(_req: Request, res: Response) {
  res.status(429).json({
    success: false,
    data: null,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests. Please slow down and try again shortly.",
    },
  });
}

export const otpSendRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export const otpVerifyRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export const callInitiationRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export const financialRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

export function idempotency(scope: string) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const rawKey =
      (req.headers["idempotency-key"] as string | undefined) ||
      (req.body?.idempotencyKey as string | undefined);

    if (!rawKey) {
      next();
      return;
    }

    const scopedKey = `${scope}:${req.user?.id ?? "anon"}:${rawKey}`;
    try {
      const existing = await prisma.idempotencyKey.findUnique({
        where: { idempotencyKey: scopedKey },
      });

      if (existing) {
        res.status(existing.statusCode).json(existing.responseBody);
        return;
      }

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          prisma.idempotencyKey
            .create({
              data: {
                idempotencyKey: scopedKey,
                userId: req.user?.id ?? null,
                route: req.originalUrl,
                statusCode: res.statusCode,
                responseBody: body as object,
              },
            })
            .catch(() => {
              // ignore race condition duplicate key
            });
        }
        return originalJson(body);
      }) as Response["json"];

      next();
    } catch (err) {
      next(err);
    }
  };
}
