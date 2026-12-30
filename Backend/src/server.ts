import http from "node:http";
import { env } from "./config/env.js";
import { prisma, verifyDatabaseConnection } from "./config/prisma.js";
import { logger } from "./shared/logger.js";
import { createApp } from "./app.js";
import { initSocketServer } from "./socket/socket.server.js";
import { startCallSweeperJob, stopCallSweeperJob } from "./jobs/call-sweeper.job.js";
import {
  startTargetsAwardJob,
  stopTargetsAwardJob,
} from "./jobs/targets-award.job.js";

async function bootstrap() {
  await verifyDatabaseConnection();

  const app = createApp();
  const httpServer = http.createServer(app);

  initSocketServer(httpServer);
  startCallSweeperJob();
  startTargetsAwardJob();

  httpServer.listen(env.PORT, "0.0.0.0", () => {
    logger.info(
      {
        port: env.PORT,
        nodeEnv: env.NODE_ENV,
        devStaticOtp: env.NODE_ENV !== "production",
      },
      `ConnectX24 Backend (Prisma) listening on http://0.0.0.0:${env.PORT}`,
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down ConnectX24 Backend gracefully...");
    stopCallSweeperJob();
    stopTargetsAwardJob();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Failed to start ConnectX24 Backend");
  process.exit(1);
});
