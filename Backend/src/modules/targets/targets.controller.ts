import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { TargetsService } from "./targets.service.js";

export class TargetsController {
  static async getMyTarget(req: AuthenticatedRequest, res: Response) {
    const year = req.query.year ? parseInt(String(req.query.year), 10) : undefined;
    const month = req.query.month ? parseInt(String(req.query.month), 10) : undefined;
    const data = await TargetsService.getMyTarget(req.user!.id, year, month);
    sendSuccess(res, data);
  }

  static async adminList(req: AuthenticatedRequest, res: Response) {
    const now = new Date();
    const year = parseInt(String(req.query.year ?? ""), 10) || now.getUTCFullYear();
    const month =
      parseInt(String(req.query.month ?? ""), 10) || now.getUTCMonth() + 1;
    const search = (req.query.search as string | undefined) || undefined;
    const status = (req.query.status as string | undefined) || undefined;
    const data = await TargetsService.listByPeriod(year, month, { search, status });
    sendSuccess(res, data);
  }

  static async adminUpsert(req: AuthenticatedRequest, res: Response) {
    const {
      id,
      title,
      periodYear,
      periodMonth,
      targetMinutes,
      prizeAmount,
      isActive,
      notes,
    } = req.body;

    const result = await TargetsService.upsertGlobalTarget(req.user!.id, {
      id: id ? parseInt(String(id), 10) : undefined,
      title,
      periodYear: parseInt(String(periodYear), 10),
      periodMonth: parseInt(String(periodMonth), 10),
      targetMinutes: parseInt(String(targetMinutes), 10),
      prizeAmount: parseFloat(String(prizeAmount)),
      isActive: isActive === undefined ? true : Boolean(isActive),
      notes,
    });
    sendSuccess(res, result, 201);
  }

  static async adminDelete(req: AuthenticatedRequest, res: Response) {
    const result = await TargetsService.deleteTarget(parseInt(req.params.id, 10));
    sendSuccess(res, result);
  }

  static async adminAward(req: AuthenticatedRequest, res: Response) {
    const { year, month } = req.body;
    const result = await TargetsService.awardCompletedTargets(
      parseInt(String(year), 10),
      parseInt(String(month), 10),
    );
    sendSuccess(res, result);
  }
}
