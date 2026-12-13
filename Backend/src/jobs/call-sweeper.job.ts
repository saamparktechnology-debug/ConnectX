// src/jobs/call-sweeper.job.ts
import { CallModel } from "../models/call.model.js";
import { UserModel } from "../models/user.model.js";
import { CallsService } from "../modules/calls/calls.service.js";
import {
  clearCallHeartbeats,
  emitToUser,
  getCallLastHeartbeat,
  isUserConnected,
} from "../socket/socket.server.js";
import { logger } from "../utils/logger.util.js";

// Allow 20s after accept for both peers to join the call screen and send their first heartbeat
const CALL_STARTUP_GRACE_MS = 20_000;
// End call if either participant stops heartbeating / disconnects for > 20s
const HEARTBEAT_TIMEOUT_MS = 20_000;

function isParticipantAlive(
  sessionUuid: string,
  userId: number,
  now: number,
): boolean {
  const lastHeartbeat = getCallLastHeartbeat(sessionUuid, userId);
  if (lastHeartbeat !== null) {
    return now - lastHeartbeat <= HEARTBEAT_TIMEOUT_MS;
  }
  // Backward compatibility for older app builds that do not send call:heartbeat yet
  return isUserConnected(userId);
}

export function startCallSweeperDaemon(): void {
  setInterval(async () => {
    try {
      // 1. Sweep expired incoming calls (> 60 seconds)
      const expired = await CallModel.findExpiredInitiated(25);
      for (const session of expired) {
        await CallsService.endCall(session.uuid, "network_drop");
        logger.info(
          { sessionUuid: session.uuid },
          "Swept expired unanswered call session to missed/completed",
        );
      }

      // 2. Monitor ongoing active calls for dead peers & balance depletion
      const ongoing = await CallModel.findActiveOngoingSessions();
      const now = Date.now();

      for (const call of ongoing) {
        const acceptedAtMs = new Date(call.accepted_at).getTime();
        const callAgeMs = now - acceptedAtMs;

        // 2a. Dead-peer / force-closed app detection
        if (callAgeMs >= CALL_STARTUP_GRACE_MS) {
          const callerAlive = isParticipantAlive(call.uuid, call.caller_id, now);
          const receiverAlive = isParticipantAlive(
            call.uuid,
            call.receiver_id,
            now,
          );

          if (!callerAlive || !receiverAlive) {
            logger.warn(
              {
                sessionUuid: call.uuid,
                callerId: call.caller_id,
                receiverId: call.receiver_id,
                callerAlive,
                receiverAlive,
              },
              "Terminating active call: participant disconnected or heartbeat timed out",
            );
            await CallsService.endCall(call.uuid, "network_drop");
            clearCallHeartbeats(call.uuid);
            continue;
          }
        }

        // 2b. Balance depletion check
        const caller = await UserModel.findById(call.caller_id);
        if (caller) {
          const currentBal = parseFloat(caller.wallet_balance);
          const elapsedSeconds = Math.floor(callAgeMs / 1000);
          const currentMinutesBilled = Math.ceil(elapsedSeconds / 60);
          const costAccrued = currentMinutesBilled * 3.0;

          // Low balance warning: emit once per session when balance < 2 minutes' worth
          const TWO_MINUTES_COST = 6.0;
          if (
            currentBal >= costAccrued &&
            currentBal < costAccrued + TWO_MINUTES_COST
          ) {
            emitToUser(call.caller_id, "call:low-balance", {
              sessionUuid: call.uuid,
              balance: currentBal.toFixed(2),
              remainingSeconds: Math.max(
                0,
                Math.floor((currentBal / 3.0) * 60),
              ),
            });
          }

          if (currentBal < costAccrued) {
            logger.warn(
              { sessionUuid: call.uuid, callerId: call.caller_id },
              "Terminating active call: Balance depleted",
            );
            emitToUser(call.caller_id, "call:balance-exhausted", {
              sessionUuid: call.uuid,
            });
            emitToUser(call.receiver_id, "call:balance-exhausted", {
              sessionUuid: call.uuid,
            });
            await CallsService.endCall(call.uuid, "balance_exhausted");
            clearCallHeartbeats(call.uuid);
          }
        }
      }
    } catch (err) {
      logger.error(
        { err },
        "Error occurred inside call sweeper daemon execution",
      );
    }
  }, 5000);
}
