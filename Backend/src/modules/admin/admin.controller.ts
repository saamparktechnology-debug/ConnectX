import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AdminService } from "./admin.service.js";

export class AdminController {
  static async dashboardOverview(_req: Request, res: Response) {
    const data = await AdminService.getDashboardOverview();
    sendSuccess(res, data);
  }

  static async listUsers(req: Request, res: Response) {
    const data = await AdminService.listUsers({
      search: req.query.search as string | undefined,
      gender: req.query.gender as string | undefined,
      status: req.query.status as string | undefined,
      categoryTag: req.query.categoryTag as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async setUserSuspension(req: AuthenticatedRequest, res: Response) {
    const userId = parseInt(req.params.id, 10);
    const suspend = Boolean(req.body.suspend ?? req.body.isSuspended ?? true);
    const data = await AdminService.setUserSuspension(
      req.user!.id,
      userId,
      suspend,
      req.body.reason,
    );
    sendSuccess(res, data);
  }

  static async setUserCategory(req: AuthenticatedRequest, res: Response) {
    const userId = parseInt(req.params.id, 10);
    const data = await AdminService.setUserCategory(
      req.user!.id,
      userId,
      req.body.categoryTag ?? null,
    );
    sendSuccess(res, data);
  }

  static async hardDeleteUser(req: AuthenticatedRequest, res: Response) {
    const userId = parseInt(req.params.id, 10);
    const data = await AdminService.hardDeleteUser(req.user!.id, userId);
    sendSuccess(res, data);
  }

  static async listCalls(req: Request, res: Response) {
    const data = await AdminService.listCalls({
      search: req.query.search as string | undefined,
      status: req.query.status as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "20"), 10) || 20,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listRecharges(req: Request, res: Response) {
    const data = await AdminService.listRecharges({
      status: req.query.status as string | undefined,
      search: req.query.search as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "20"), 10) || 20,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listLedger(req: Request, res: Response) {
    const data = await AdminService.listLedger({
      type: req.query.type as string | undefined,
      direction: req.query.direction as string | undefined,
      search: req.query.search as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async manualLedgerAdjust(req: AuthenticatedRequest, res: Response) {
    const data = await AdminService.manualLedgerAdjust(req.user!.id, req.body);
    sendSuccess(res, data);
  }

  static async listVerifications(req: Request, res: Response) {
    const data = await AdminService.listVerifications({
      status: (req.query.status as string | undefined) || "pending",
      search: req.query.search as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listWithdrawals(req: Request, res: Response) {
    const data = await AdminService.listWithdrawals({
      status: (req.query.status as string | undefined) || "pending",
      search: req.query.search as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listFlaggedReviews(req: Request, res: Response) {
    const data = await AdminService.listFlaggedReviews({
      search: req.query.search as string | undefined,
      rating: req.query.rating as string | undefined,
      flaggedOnly: req.query.flaggedOnly as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listPromotions(req: Request, res: Response) {
    const data = await AdminService.listPromotions({
      search: req.query.search as string | undefined,
      status: req.query.status as string | undefined,
      targetGender: req.query.targetGender as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "25"), 10) || 25,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async togglePromotionStatus(req: AuthenticatedRequest, res: Response) {
    const promoId = parseInt(req.params.id, 10);
    const data = await AdminService.togglePromotionStatus(
      req.user!.id,
      promoId,
      Boolean(req.body.isActive),
    );
    sendSuccess(res, data);
  }

  static async listAuditLogs(req: Request, res: Response) {
    const data = await AdminService.listAuditLogs({
      search: req.query.search as string | undefined,
      action: req.query.action as string | undefined,
      entityType: req.query.entityType as string | undefined,
      fromDate: req.query.fromDate as string | undefined,
      toDate: req.query.toDate as string | undefined,
      limit: parseInt(String(req.query.limit ?? "50"), 10) || 50,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
    });
    sendSuccess(res, data);
  }

  static async listConfig(_req: Request, res: Response) {
    const data = await AdminService.listConfig();
    sendSuccess(res, data);
  }

  static async updateConfig(req: Request, res: Response) {
    const data = await AdminService.updateConfig(
      req.params.key,
      String(req.body.value ?? ""),
    );
    sendSuccess(res, data);
  }
}
