import type { Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { CallsService } from "./calls.service.js";
import { recordCallHeartbeat } from "../../socket/socket.server.js";

export class CallsController {
  static async initiate(req: AuthenticatedRequest, res: Response) {
    const call = await CallsService.initiateCall(
      req.user!.id,
      req.body.receiverUuid,
    );
    sendSuccess(res, call, 201);
  }

  static async initiateRandom(req: AuthenticatedRequest, res: Response) {
    const call = await CallsService.initiateRandomCall(req.user!.id);
    sendSuccess(res, call, 201);
  }

  static async getIncoming(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.getIncomingCall(req.user!.id);
    sendSuccess(res, data);
  }

  static async getHistory(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.getCallHistory(req.user!.id, {
      limit: parseInt(String(req.query.limit ?? "20"), 10) || 20,
      offset: parseInt(String(req.query.offset ?? "0"), 10) || 0,
      direction: (req.query.direction as string) || "all",
      search: (req.query.search as string) || "",
      onlineOnly:
        req.query.onlineOnly === "true" || req.query.onlineOnly === "1",
    });
    sendSuccess(res, data);
  }

  static async getToken(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.getRoomToken(req.user!.id, req.params.uuid);
    sendSuccess(res, data);
  }

  static async accept(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.acceptCall(req.user!.id, req.params.uuid);
    sendSuccess(res, data);
  }

  static async reject(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.rejectCall(req.user!.id, req.params.uuid);
    sendSuccess(res, data);
  }

  static async heartbeat(req: AuthenticatedRequest, res: Response) {
    recordCallHeartbeat(req.params.uuid, req.user!.id);
    sendSuccess(res, { ok: true });
  }

  static async end(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.endCall(
      req.params.uuid,
      req.body?.reason || "user_ended",
    );
    sendSuccess(res, data);
  }

  static async getStatus(req: AuthenticatedRequest, res: Response) {
    const data = await CallsService.getCallStatus(req.user!.id, req.params.uuid);
    sendSuccess(res, data);
  }
}
