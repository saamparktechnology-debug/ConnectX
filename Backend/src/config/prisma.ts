// src/config/prisma.ts
import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";
import { logger } from "../shared/logger.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function verifyDatabaseConnection(): Promise<void> {
  await prisma.$connect();
  logger.info("Prisma connected to MySQL database.");
}
