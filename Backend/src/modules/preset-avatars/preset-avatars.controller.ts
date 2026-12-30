import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../../shared/middleware/auth.js";
import { sendSuccess } from "../../shared/response.js";
import { AppError } from "../../shared/errors.js";
import { PresetAvatarsService } from "./preset-avatars.service.js";

function getRequestOrigin(req: Request): string | undefined {
  const host = req.get("host");
  return host ? `${req.protocol}://${host}` : undefined;
}

export class PresetAvatarsController {
  static async listPublic(req: Request, res: Response) {
    const gender =
      typeof req.query.gender === "string" ? req.query.gender : undefined;
    const avatars = await PresetAvatarsService.listPublic(
      gender,
      getRequestOrigin(req),
    );
    sendSuccess(res, { avatars });
  }

  static async listAdmin(req: AuthenticatedRequest, res: Response) {
    const data = await PresetAvatarsService.listAdmin(
      {
        search:
          typeof req.query.search === "string" ? req.query.search : undefined,
        gender:
          typeof req.query.gender === "string" ? req.query.gender : undefined,
        status:
          typeof req.query.status === "string" ? req.query.status : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
        offset: req.query.offset ? Number(req.query.offset) : undefined,
      },
      getRequestOrigin(req),
    );
    sendSuccess(res, data);
  }

  static async create(req: AuthenticatedRequest, res: Response) {
    const created = await PresetAvatarsService.create(
      req.user!.id,
      req.body,
      req.file,
      getRequestOrigin(req),
    );
    sendSuccess(res, created, 201);
  }

  static async update(req: AuthenticatedRequest, res: Response) {
    const id = parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      throw new AppError(400, "INVALID_ID", "Valid avatar id is required.");
    }
    const updated = await PresetAvatarsService.update(
      req.user!.id,
      id,
      req.body,
      req.file,
      getRequestOrigin(req),
    );
    sendSuccess(res, updated);
  }

  static async remove(req: AuthenticatedRequest, res: Response) {
    const id = parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      throw new AppError(400, "INVALID_ID", "Valid avatar id is required.");
    }
    const result = await PresetAvatarsService.remove(req.user!.id, id);
    sendSuccess(res, result);
  }
}
