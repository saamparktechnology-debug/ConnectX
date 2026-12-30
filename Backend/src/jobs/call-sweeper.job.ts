import { prisma } from "../config/prisma.js";
import { CallsService, CALLER_RATE_PER_MIN } from "../modules/calls/calls.service.js";
import { emitToUser, getLastHeartbeat } from "../socket/socket.server.js";
import { logger } from "../shared/logger.js";

const SWEEP_INTERVAL_MS = 5000;
const HEARTBEAT_GRACE_MS = 20_000;
const HEARTBEAT_TIMEOUT_MS = 20_000;
const LOW_BALANCE_WARNING_INR = 6.0;

let sweeperTimer: NodeJS.Timeout | null = null;
const warnedCalls = new Set<string>();

async function sweepOnce(): Promise<void> {
  const now = new Date();
  const nowMs = now.getTime();

  // 1. Expire ringing calls past expiresAt
  const expiredRinging = await prisma.callSession.findMany({
    where: {
      status: { in: ["initiated", "ringing"] },
      expiresAt: { lte: now },
    },
    select: { uuid: true },
  });

  for (const call of expiredRinging) {
    await CallsService.endCall(call.uuid, "ring_timeout").catch(() => {});
  }

  // 2. Monitor accepted calls for dead heartbeats and exhausted balance
  const activeCalls = await prisma.callSession.findMany({
    where: { status: "accepted" },
    include: {
      caller: { select: { id: true, walletBalance: true } },
    },
  });

  for (const call of activeCalls) {
    if (!call.acceptedAt) continue;
    const elapsedMs = nowMs - call.acceptedAt.getTime();

    // Heartbeat check after initial grace period
    if (elapsedMs > HEARTBEAT_GRACE_MS) {
      const callerHb = getLastHeartbeat(call.uuid, call.callerId);
      const receiverHb = call.receiverId
        ? getLastHeartbeat(call.uuid, call.receiverId)
        : undefined;

      const callerStale = !callerHb || nowMs - callerHb > HEARTBEAT_TIMEOUT_MS;
      const receiverStale =
        Boolean(call.receiverId) &&
        (!receiverHb || nowMs - receiverHb > HEARTBEAT_TIMEOUT_MS);

      if (callerStale && receiverStale) {
        await CallsService.endCall(call.uuid, "heartbeat_timeout").catch(() => {});
        warnedCalls.delete(call.uuid);
        continue;
      }
    }

    // Balance check
    const elapsedMinutes = Math.ceil(Math.max(1, elapsedMs / 1000) / 60);
    const projectedCost = elapsedMinutes * CALLER_RATE_PER_MIN;
    const balance = Number(call.caller.walletBalance);
    const remaining = balance - projectedCost;

    if (remaining <= 0) {
      await CallsService.endCall(call.uuid, "balance_exhausted").catch(() => {});
      warnedCalls.delete(call.uuid);
      continue;
    }

    if (remaining < LOW_BALANCE_WARNING_INR && !warnedCalls.has(call.uuid)) {
      warnedCalls.add(call.uuid);
      emitToUser(call.callerId, "call:low-balance", {
        callUuid: call.uuid,
        remainingBalance: remaining.toFixed(2),
      });
    }
  }
}

export function startCallSweeperJob(): void {
  if (sweeperTimer) return;
  sweeperTimer = setInterval(() => {
    sweepOnce().catch((err) => {
      logger.warn({ err }, "[CallSweeper] Sweep cycle failed");
    });
  }, SWEEP_INTERVAL_MS);
  logger.info("[CallSweeper] Started (5s interval)");
}

export function stopCallSweeperJob(): void {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
  }
}
