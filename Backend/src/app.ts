import path from "node:path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { errorHandler } from "./shared/middleware/errorHandler.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { callsRouter } from "./modules/calls/calls.routes.js";
import { walletRouter } from "./modules/wallet/wallet.routes.js";
import { rechargesRouter } from "./modules/recharges/recharges.routes.js";
import { withdrawalsRouter } from "./modules/withdrawals/withdrawals.routes.js";
import { verificationRouter } from "./modules/verification/verification.routes.js";
import { ratingsRouter } from "./modules/ratings/ratings.routes.js";
import { targetsRouter } from "./modules/targets/targets.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { presetAvatarsRouter } from "./modules/preset-avatars/preset-avatars.routes.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(cors({ origin: "*", credentials: false }));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  // Static uploads (recordings, avatars, preset avatars)
  app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads"), { maxAge: "7d" }));

  // Health probe
  app.get("/health", (_req, res) => {
    res.json({
      success: true,
      data: {
        status: "ok",
        service: "connectx-backend-prisma",
        timestamp: new Date().toISOString(),
      },
      error: null,
    });
  });

  // Mount all modular routers under /api/v1
  const api = express.Router();
  api.use(authRouter);
  api.use(usersRouter);
  api.use(callsRouter);
  api.use(walletRouter);
  api.use(rechargesRouter);
  api.use(withdrawalsRouter);
  api.use(verificationRouter);
  api.use(ratingsRouter);
  api.use(targetsRouter);
  api.use(presetAvatarsRouter);
  api.use(adminRouter);

  app.use("/api/v1", api);

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      data: null,
      error: {
        code: "NOT_FOUND",
        message: "Requested endpoint does not exist.",
      },
    });
  });

  app.use(errorHandler);

  return app;
}
