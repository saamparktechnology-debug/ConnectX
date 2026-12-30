import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { validate } from "../../shared/middleware/validate.js";
import { SubmitRatingSchema } from "./ratings.validator.js";
import { RatingsController } from "./ratings.controller.js";

export const ratingsRouter = Router();

ratingsRouter.get("/ratings/pending", authenticate, asyncHandler(RatingsController.getPending));
ratingsRouter.post(
  "/ratings/submit",
  authenticate,
  validate({ body: SubmitRatingSchema }),
  asyncHandler(RatingsController.submit),
);
