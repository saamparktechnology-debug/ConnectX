import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { callInitiationRateLimiter } from "../../shared/middleware/rateLimiter.js";
import { validate } from "../../shared/middleware/validate.js";
import { InitiateCallSchema } from "./calls.validator.js";
import { CallsController } from "./calls.controller.js";

export const callsRouter = Router();

callsRouter.post(
  "/calls/initiate",
  authenticate,
  callInitiationRateLimiter,
  validate({ body: InitiateCallSchema }),
  asyncHandler(CallsController.initiate),
);
callsRouter.post(
  "/calls/random",
  authenticate,
  callInitiationRateLimiter,
  asyncHandler(CallsController.initiateRandom),
);
callsRouter.get("/calls/incoming", authenticate, asyncHandler(CallsController.getIncoming));
callsRouter.get("/calls/history", authenticate, asyncHandler(CallsController.getHistory));
callsRouter.post("/calls/:uuid/token", authenticate, asyncHandler(CallsController.getToken));
callsRouter.post("/calls/:uuid/accept", authenticate, asyncHandler(CallsController.accept));
callsRouter.post("/calls/:uuid/reject", authenticate, asyncHandler(CallsController.reject));
callsRouter.post("/calls/:uuid/heartbeat", authenticate, asyncHandler(CallsController.heartbeat));
callsRouter.post("/calls/:uuid/end", authenticate, asyncHandler(CallsController.end));
callsRouter.get("/calls/:uuid", authenticate, asyncHandler(CallsController.getStatus));
