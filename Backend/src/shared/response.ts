// src/shared/response.ts
import { Response } from "express";

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = 200,
): Response {
  return res.status(statusCode).json({
    success: true,
    data,
    error: null,
  });
}

export function sendCreated<T>(res: Response, data: T): Response {
  return sendSuccess(res, data, 201);
}
