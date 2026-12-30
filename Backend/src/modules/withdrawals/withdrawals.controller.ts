import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { WithdrawalsService } from "./withdrawals.service.js";

export class WithdrawalsController {
  static async request(req: AuthenticatedRequest, res: Response) {
    const { amount, upiId, idempotencyKey } = req.body;
    const result = await WithdrawalsService.requestWithdrawal(
      req.user!.id,
      amount,
      upiId,
      idempotencyKey,
    );
    sendSuccess(res, result, 201);
  }

  static async history(req: AuthenticatedRequest, res: Response) {
    const limit = parseInt(String(req.query.limit ?? "20"), 10) || 20;
    const offset = parseInt(String(req.query.offset ?? "0"), 10) || 0;
    const data = await WithdrawalsService.getUserHistory(
      req.user!.id,
      limit,
      offset,
    );
    sendSuccess(res, data);
  }

  static async adminSettle(req: AuthenticatedRequest, res: Response) {
    const { action, note } = req.body;
    const result = await WithdrawalsService.settleWithdrawal(
      req.user!.id,
      parseInt(req.params.id, 10),
      action,
      note,
    );
    sendSuccess(res, result);
  }
}
