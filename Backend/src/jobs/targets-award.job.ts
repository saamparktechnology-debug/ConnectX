import { TargetsService } from "../modules/targets/targets.service.js";
import { logger } from "../utils/logger.util.js";

/**
 * Runs hourly.
 * - Sweeps the current month so newly created/edited global targets credit achievers automatically.
 * - On the 1st of each month (00:00 UTC), performs a final sweep of the previous month.
 */
export function startTargetsAwardDaemon(): void {
  const tick = async () => {
    const now = new Date();
    const currYear = now.getUTCFullYear();
    const currMonth = now.getUTCMonth() + 1;

    try {
      await TargetsService.awardCompletedTargets(currYear, currMonth);

      if (now.getUTCDate() === 1 && now.getUTCHours() === 0) {
        const prevYear = currMonth === 1 ? currYear - 1 : currYear;
        const prevMonth = currMonth === 1 ? 12 : currMonth - 1;
        const result = await TargetsService.awardCompletedTargets(
          prevYear,
          prevMonth,
        );
        logger.info(result, "previous month target awards sweep completed");
      }
    } catch (err) {
      logger.error({ err }, "monthly target award daemon failed");
    }
  };

  setInterval(tick, 60 * 60 * 1000);
  logger.info("Targets award daemon started");
}
