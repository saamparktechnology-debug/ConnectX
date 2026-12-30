import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { asyncHandler } from "../../shared/asyncHandler.js";
import { WalletController } from "./wallet.controller.js";

export const walletRouter = Router();

walletRouter.get("/wallet/history", authenticate, asyncHandler(WalletController.getHistory));
walletRouter.get("/wallet/balance", authenticate, asyncHandler(WalletController.getBalance));
