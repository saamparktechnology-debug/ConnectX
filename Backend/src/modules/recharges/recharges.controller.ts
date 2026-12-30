import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AppError } from "../../shared/errors.js";
import { logger } from "../../shared/logger.js";
import { RechargesService } from "./recharges.service.js";
import { RechargeTiersService } from "./recharge-tiers.service.js";

export class RechargesController {
  static async listActiveTiers(_req: AuthenticatedRequest, res: Response) {
    const tiers = await RechargeTiersService.listActiveTiers();
    sendSuccess(res, { tiers });
  }

  static async adminListTiers(req: Request, res: Response) {
    const data = await RechargeTiersService.listAllTiers({
      search: (req.query.search as string) || undefined,
      status: (req.query.status as string) || undefined,
      featured: (req.query.featured as string) || undefined,
    });
    sendSuccess(res, data);
  }

  static async adminCreateTier(req: Request, res: Response) {
    const tier = await RechargeTiersService.createTier({
      title: req.body?.title,
      minAmount: Number(req.body?.minAmount),
      bonusPercent: Number(req.body?.bonusPercent),
      badgeText: req.body?.badgeText,
      isFeatured: Boolean(req.body?.isFeatured),
      isActive: req.body?.isActive !== false,
      sortOrder: Number(req.body?.sortOrder ?? 0),
    });
    sendSuccess(res, tier, 201);
  }

  static async adminUpdateTier(req: Request, res: Response) {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      throw new AppError(400, "INVALID_ID", "Invalid tier ID.");
    }
    const tier = await RechargeTiersService.updateTier(id, {
      title: req.body?.title,
      minAmount:
        req.body?.minAmount !== undefined
          ? Number(req.body.minAmount)
          : undefined,
      bonusPercent:
        req.body?.bonusPercent !== undefined
          ? Number(req.body.bonusPercent)
          : undefined,
      badgeText: req.body?.badgeText,
      isFeatured:
        req.body?.isFeatured !== undefined
          ? Boolean(req.body.isFeatured)
          : undefined,
      isActive:
        req.body?.isActive !== undefined
          ? Boolean(req.body.isActive)
          : undefined,
      sortOrder:
        req.body?.sortOrder !== undefined
          ? Number(req.body.sortOrder)
          : undefined,
    });
    sendSuccess(res, tier);
  }

  static async adminDeleteTier(req: Request, res: Response) {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      throw new AppError(400, "INVALID_ID", "Invalid tier ID.");
    }
    await RechargeTiersService.deleteTier(id);
    sendSuccess(res, { deleted: true });
  }

  static async initiate(req: AuthenticatedRequest, res: Response) {
    const { amount, idempotencyKey } = req.body;
    const checkout = await RechargesService.initiateRecharge(
      req.user!.id,
      amount,
      idempotencyKey,
    );
    sendSuccess(res, checkout, 201);
  }

  static async payuCallback(req: Request, res: Response) {
    try {
      await RechargesService.processCallback(req.body);
      logger.info({ txnid: req.body?.txnid }, "[PayU] Callback processed");
    } catch (err) {
      logger.error({ err, txnid: req.body?.txnid }, "[PayU] Callback error");
    }

    res.status(200).send(`
      <!doctype html>
      <html>
        <head><meta charset="utf-8"/><title>Payment</title></head>
        <body>
          <p>CALLBACK_PROCESSED_SUCCESSFULLY</p>
          <script>
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage('CALLBACK_PROCESSED_SUCCESSFULLY');
            }
          </script>
        </body>
      </html>
    `);
  }

  static async getInvoice(req: AuthenticatedRequest, res: Response) {
    const data = await RechargesService.getInvoice(
      req.user!.id,
      req.params.idOrUuid,
    );
    sendSuccess(res, data);
  }

  static async adminReconcile(req: AuthenticatedRequest, res: Response) {
    const rechargeId = parseInt(req.params.id, 10);
    const note = String(req.body?.note || "").trim();
    if (!note) {
      throw new AppError(
        400,
        "NOTE_REQUIRED",
        "Audit justification note is required.",
      );
    }
    const result = await RechargesService.manualReconcile(
      req.user!.id,
      rechargeId,
      note,
    );
    sendSuccess(res, result);
  }
}
