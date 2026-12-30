import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { WalletService } from "./wallet.service.js";

export class WalletController {
  static async getHistory(req: AuthenticatedRequest, res: Response) {
    const limit = parseInt(String(req.query.limit ?? "20"), 10) || 20;
    const offset = parseInt(String(req.query.offset ?? "0"), 10) || 0;
    const txs = await WalletService.getUserHistory(req.user!.id, limit, offset);
    sendSuccess(res, txs);
  }

  static async getBalance(req: AuthenticatedRequest, res: Response) {
    const data = await WalletService.getBalance(req.user!.id);
    sendSuccess(res, data);
  }
}
