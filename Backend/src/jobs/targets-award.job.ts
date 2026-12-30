import { TargetsService } from "../modules/targets/targets.service.js";
import { logger } from "../shared/logger.js";

const ONE_HOUR_MS = 60 * 60 * 1000;
let timer: NodeJS.Timeout | null = null;

async function runTargetsSweep(): Promise<void> {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  await TargetsService.awardCompletedTargets(year, month);

  // Also sweep previous month in case calls finalized near month rollover
  const prevDate = new Date(Date.UTC(year, month - 2, 1));
  await TargetsService.awardCompletedTargets(
    prevDate.getUTCFullYear(),
    prevDate.getUTCMonth() + 1,
  );
}

export function startTargetsAwardJob(): void {
  if (timer) return;
  timer = setInterval(() => {
    runTargetsSweep().catch((err) => {
      logger.warn({ err }, "[TargetsAwardJob] Hourly sweep failed");
    });
  }, ONE_HOUR_MS);
  logger.info("[TargetsAwardJob] Started (hourly interval)");
}

export function stopTargetsAwardJob(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
