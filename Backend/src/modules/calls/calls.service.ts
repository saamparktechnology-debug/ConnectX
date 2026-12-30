import { Prisma } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors.js";
import { ZegoCloudService } from "./zego.service.js";
import { WalletService } from "../wallet/wallet.service.js";
import { TargetsService } from "../targets/targets.service.js";
import {
  clearCallHeartbeats,
  emitToUser,
  recordCallHeartbeat,
} from "../../socket/socket.server.js";
import { PushService } from "../../shared/push.js";
import { logger } from "../../shared/logger.js";

export const CALLER_RATE_PER_MIN = 3.0;
export const RECEIVER_RATE_PER_MIN = 1.5;
export const MIN_CALL_BALANCE = 3.0;
const RING_TIMEOUT_MS = 45_000;

export class CallsService {
  static async initiateCall(callerId: number, receiverUuid: string) {
    const [caller, receiver] = await Promise.all([
      prisma.user.findFirst({ where: { id: callerId, deletedAt: null } }),
      prisma.user.findFirst({ where: { uuid: receiverUuid, deletedAt: null } }),
    ]);

    if (!caller) throw new AppError(404, "CALLER_NOT_FOUND", "Caller not found.");
    if (!receiver) {
      throw new AppError(404, "RECEIVER_NOT_FOUND", "Companion not found.");
    }
    if (caller.id === receiver.id) {
      throw new AppError(400, "SELF_CALL", "Cannot call yourself.");
    }
    if (Number(caller.walletBalance) < MIN_CALL_BALANCE) {
      throw new AppError(
        402,
        "INSUFFICIENT_BALANCE",
        `Minimum balance of ₹${MIN_CALL_BALANCE.toFixed(2)} is required to start a call.`,
      );
    }
    if (
      receiver.accountState !== "active" ||
      receiver.verificationStatus !== "approved" ||
      !receiver.isOnline
    ) {
      throw new AppError(
        409,
        "COMPANION_OFFLINE",
        "This companion is currently offline or unavailable.",
      );
    }

    // Auto-close any expired ringing/initiated sessions so stale rows don't block new calls
    await prisma.callSession.updateMany({
      where: {
        status: { in: ["initiated", "ringing"] },
        expiresAt: { lte: new Date() },
      },
      data: {
        status: "missed",
        endedAt: new Date(),
        endReason: "ring_timeout",
      },
    });

    const busyCall = await prisma.callSession.findFirst({
      where: {
        status: { in: ["initiated", "ringing", "accepted"] },
        OR: [
          { callerId: caller.id },
          { receiverId: caller.id },
          { callerId: receiver.id },
          { receiverId: receiver.id },
        ],
      },
      select: { id: true, callerId: true, receiverId: true },
    });

    if (busyCall) {
      throw new AppError(
        409,
        "LINE_BUSY",
        "Either you or the companion is already on another call.",
      );
    }

    const callUuid = uuidv4();
    const roomId = `room_${callUuid.replace(/-/g, "").slice(0, 16)}`;
    const expiresAt = new Date(Date.now() + RING_TIMEOUT_MS);

    const session = await prisma.callSession.create({
      data: {
        uuid: callUuid,
        roomId,
        callerId: caller.id,
        receiverId: receiver.id,
        status: "ringing",
        expiresAt,
      },
    });

    const callerToken = ZegoCloudService.generateRoomToken(String(caller.id));

    emitToUser(receiver.id, "call:incoming", {
      callUuid: session.uuid,
      roomId: session.roomId,
      caller: {
        id: caller.id,
        uuid: caller.uuid,
        nickname: caller.nickname,
        avatarUrl: caller.avatarUrl,
      },
      expiresAt: session.expiresAt,
    });

    PushService.sendToUser(receiver.id, {
      title: "Incoming Voice Call",
      body: `${caller.nickname} is calling you on ConnectX24`,
      data: {
        type: "incoming_call",
        callUuid: session.uuid,
        roomId: session.roomId,
        callerNickname: caller.nickname,
      },
      channelId: "calls",
      priority: "high",
    }).catch(() => {});

    return {
      sessionUuid: session.uuid,
      callUuid: session.uuid,
      roomId: session.roomId,
      status: session.status,
      expiresAt: session.expiresAt,
      timeoutSeconds: Math.round(RING_TIMEOUT_MS / 1000),
      callerToken,
      zegoAppId: env.ZEGO_APP_ID,
      zegoToken: callerToken,
      receiverUuid: receiver.uuid,
      receiverNickname: receiver.nickname,
      receiverAvatarUrl: receiver.avatarUrl,
      receiver: {
        id: receiver.id,
        uuid: receiver.uuid,
        nickname: receiver.nickname,
        avatarUrl: receiver.avatarUrl,
      },
    };
  }

  static async initiateRandomCall(callerId: number) {
    const caller = await prisma.user.findFirst({
      where: { id: callerId, deletedAt: null },
    });
    if (!caller) throw new AppError(404, "CALLER_NOT_FOUND", "Caller not found.");
    if (Number(caller.walletBalance) < MIN_CALL_BALANCE) {
      throw new AppError(
        402,
        "INSUFFICIENT_BALANCE",
        `Minimum balance of ₹${MIN_CALL_BALANCE.toFixed(2)} is required to start a call.`,
      );
    }

    await prisma.callSession.updateMany({
      where: {
        status: { in: ["initiated", "ringing"] },
        expiresAt: { lte: new Date() },
      },
      data: {
        status: "missed",
        endedAt: new Date(),
        endReason: "ring_timeout",
      },
    });

    const callerBusy = await prisma.callSession.findFirst({
      where: {
        status: { in: ["initiated", "ringing", "accepted"] },
        OR: [{ callerId }, { receiverId: callerId }],
      },
      select: { id: true },
    });
    if (callerBusy) {
      throw new AppError(409, "CALLER_BUSY", "You already have an active call.");
    }

    const busySessions = await prisma.callSession.findMany({
      where: { status: { in: ["initiated", "ringing", "accepted"] } },
      select: { receiverId: true, callerId: true },
    });
    const busyIds = new Set<number>([callerId]);
    for (const s of busySessions) {
      if (s.receiverId) busyIds.add(s.receiverId);
      busyIds.add(s.callerId);
    }

    const candidates = await prisma.user.findMany({
      where: {
        gender: "female",
        isOnline: true,
        verificationStatus: "approved",
        accountState: "active",
        deletedAt: null,
        id: { notIn: Array.from(busyIds) },
      },
      orderBy: { lastSeenAt: "desc" },
      take: 5,
    });

    if (candidates.length === 0) {
      throw new AppError(
        404,
        "NO_COMPANIONS_AVAILABLE",
        "No companions are currently online. Please try again shortly.",
      );
    }

    const callUuid = uuidv4();
    const roomId = `room_${callUuid.replace(/-/g, "").slice(0, 16)}`;
    const expiresAt = new Date(Date.now() + RING_TIMEOUT_MS);

    const session = await prisma.$transaction(async (tx) => {
      const created = await tx.callSession.create({
        data: {
          uuid: callUuid,
          roomId,
          callerId,
          receiverId: null,
          status: "ringing",
          expiresAt,
        },
      });

      await tx.callBroadcastTarget.createMany({
        data: candidates.map((c) => ({
          sessionId: created.id,
          receiverId: c.id,
          status: "ringing",
        })),
      });

      return created;
    });

    const callerToken = ZegoCloudService.generateRoomToken(String(caller.id));

    for (const c of candidates) {
      emitToUser(c.id, "call:incoming", {
        callUuid: session.uuid,
        roomId: session.roomId,
        isRandom: true,
        caller: {
          id: caller.id,
          uuid: caller.uuid,
          nickname: caller.nickname,
          avatarUrl: caller.avatarUrl,
        },
        expiresAt: session.expiresAt,
      });

      PushService.sendToUser(c.id, {
        title: "Incoming Random Call",
        body: `${caller.nickname} is looking to talk`,
        data: {
          type: "incoming_call",
          callUuid: session.uuid,
          roomId: session.roomId,
        },
        channelId: "calls",
        priority: "high",
      }).catch(() => {});
    }

    return {
      sessionUuid: session.uuid,
      callUuid: session.uuid,
      roomId: session.roomId,
      status: session.status,
      expiresAt: session.expiresAt,
      timeoutSeconds: Math.round(RING_TIMEOUT_MS / 1000),
      callerToken,
      zegoAppId: env.ZEGO_APP_ID,
      zegoToken: callerToken,
      broadcastCount: candidates.length,
    };
  }

  static async getIncomingCall(userId: number) {
    const now = new Date();
    const direct = await prisma.callSession.findFirst({
      where: {
        receiverId: userId,
        status: "ringing",
        expiresAt: { gt: now },
      },
      include: {
        caller: {
          select: { id: true, uuid: true, nickname: true, avatarUrl: true },
        },
      },
      orderBy: { id: "desc" },
    });

    if (direct) {
      return {
        callUuid: direct.uuid,
        roomId: direct.roomId,
        expiresAt: direct.expiresAt,
        caller: direct.caller,
      };
    }

    const broadcast = await prisma.callBroadcastTarget.findFirst({
      where: {
        receiverId: userId,
        status: "ringing",
        session: { status: "ringing", expiresAt: { gt: now } },
      },
      include: {
        session: {
          include: {
            caller: {
              select: { id: true, uuid: true, nickname: true, avatarUrl: true },
            },
          },
        },
      },
      orderBy: { id: "desc" },
    });

    if (broadcast) {
      return {
        callUuid: broadcast.session.uuid,
        roomId: broadcast.session.roomId,
        expiresAt: broadcast.session.expiresAt,
        caller: broadcast.session.caller,
      };
    }

    return null;
  }

  static async acceptCall(receiverId: number, callUuid: string) {
    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.callSession.findUnique({
        where: { uuid: callUuid },
      });
      if (!session) {
        throw new AppError(404, "CALL_NOT_FOUND", "Call session not found.");
      }
      if (session.status !== "ringing") {
        throw new AppError(
          409,
          "CALL_NOT_RINGING",
          "Call is no longer ringing or was already accepted.",
        );
      }

      if (session.receiverId && session.receiverId !== receiverId) {
        throw new AppError(403, "FORBIDDEN", "You are not the target of this call.");
      }

      if (!session.receiverId) {
        const target = await tx.callBroadcastTarget.findUnique({
          where: {
            sessionId_receiverId: { sessionId: session.id, receiverId },
          },
        });
        if (!target || target.status !== "ringing") {
          throw new AppError(
            403,
            "NOT_INVITED",
            "You were not invited to this call.",
          );
        }

        await tx.callBroadcastTarget.update({
          where: { id: target.id },
          data: { status: "accepted" },
        });
        await tx.callBroadcastTarget.updateMany({
          where: {
            sessionId: session.id,
            receiverId: { not: receiverId },
            status: "ringing",
          },
          data: { status: "cancelled" },
        });
      }

      const updated = await tx.callSession.update({
        where: { id: session.id },
        data: {
          receiverId,
          status: "accepted",
          acceptedAt: new Date(),
        },
      });

      const otherTargets = await tx.callBroadcastTarget.findMany({
        where: { sessionId: session.id, receiverId: { not: receiverId } },
        select: { receiverId: true },
      });

      return { session: updated, otherTargetIds: otherTargets.map((t) => t.receiverId) };
    });

    recordCallHeartbeat(callUuid, result.session.callerId);
    recordCallHeartbeat(callUuid, receiverId);

    const receiver = await prisma.user.findUnique({
      where: { id: receiverId },
      select: { id: true, uuid: true, nickname: true, avatarUrl: true },
    });

    const receiverToken = ZegoCloudService.generateRoomToken(String(receiverId));

    emitToUser(result.session.callerId, "call:accepted", {
      callUuid: result.session.uuid,
      roomId: result.session.roomId,
      acceptedAt: result.session.acceptedAt,
      receiver,
    });

    for (const otherId of result.otherTargetIds) {
      emitToUser(otherId, "call:ended", {
        callUuid: result.session.uuid,
        reason: "accepted_by_other",
      });
    }

    return {
      callUuid: result.session.uuid,
      roomId: result.session.roomId,
      status: result.session.status,
      acceptedAt: result.session.acceptedAt,
      zegoAppId: env.ZEGO_APP_ID,
      zegoToken: receiverToken,
    };
  }

  static async rejectCall(receiverId: number, callUuid: string) {
    const session = await prisma.callSession.findUnique({
      where: { uuid: callUuid },
    });
    if (!session) {
      throw new AppError(404, "CALL_NOT_FOUND", "Call session not found.");
    }
    if (session.status !== "ringing") {
      return { callUuid, status: session.status };
    }

    if (session.receiverId === null) {
      await prisma.callBroadcastTarget.updateMany({
        where: { sessionId: session.id, receiverId, status: "ringing" },
        data: { status: "rejected" },
      });

      const remaining = await prisma.callBroadcastTarget.count({
        where: { sessionId: session.id, status: "ringing" },
      });

      if (remaining === 0) {
        await prisma.callSession.update({
          where: { id: session.id },
          data: { status: "rejected", endedAt: new Date(), endReason: "all_rejected" },
        });
        emitToUser(session.callerId, "call:rejected", {
          callUuid: session.uuid,
          reason: "all_rejected",
        });
      }
      return { callUuid, status: "rejected" };
    }

    if (session.receiverId !== receiverId && session.callerId !== receiverId) {
      throw new AppError(403, "FORBIDDEN", "Not a participant of this call.");
    }

    await prisma.callSession.update({
      where: { id: session.id },
      data: { status: "rejected", endedAt: new Date(), endReason: "rejected" },
    });

    emitToUser(session.callerId, "call:rejected", {
      callUuid: session.uuid,
      reason: "rejected",
    });

    return { callUuid, status: "rejected" };
  }

  static async endCall(callUuid: string, reason = "user_ended") {
    const outcome = await prisma.$transaction(async (tx) => {
      const session = await tx.callSession.findUnique({
        where: { uuid: callUuid },
      });
      if (!session) {
        throw new AppError(404, "CALL_NOT_FOUND", "Call session not found.");
      }

      if (
        session.status === "completed" ||
        session.status === "cancelled" ||
        session.status === "missed" ||
        session.status === "rejected" ||
        session.status === "failed"
      ) {
        return { alreadyEnded: true, session, history: null as null | { id: number; billedMinutes: number; amountDeducted: string; amountEarned: string } };
      }

      const now = new Date();
      const wasAccepted = session.status === "accepted" && Boolean(session.acceptedAt);
      const nextStatus = wasAccepted
        ? "completed"
        : reason === "ring_timeout"
          ? "missed"
          : "cancelled";

      const updatedSession = await tx.callSession.update({
        where: { id: session.id },
        data: {
          status: nextStatus,
          endedAt: now,
          endReason: reason,
        },
      });

      await tx.callBroadcastTarget.updateMany({
        where: { sessionId: session.id, status: "ringing" },
        data: { status: reason === "ring_timeout" ? "missed" : "cancelled" },
      });

      if (!wasAccepted || !session.receiverId || !session.acceptedAt) {
        return { alreadyEnded: false, session: updatedSession, history: null };
      }

      const durationSeconds = Math.max(
        0,
        Math.floor((now.getTime() - session.acceptedAt.getTime()) / 1000),
      );
      const billedMinutes =
        durationSeconds > 0 ? Math.ceil(durationSeconds / 60) : 0;

      const caller = await tx.user.findUnique({
        where: { id: session.callerId },
        select: { walletBalance: true },
      });
      const availableBalance = Number(caller?.walletBalance ?? 0);

      const rawDebit = Number((billedMinutes * CALLER_RATE_PER_MIN).toFixed(2));
      const actualDebit = Math.min(rawDebit, availableBalance);
      const effectiveMinutes =
        rawDebit > 0 ? (actualDebit / rawDebit) * billedMinutes : 0;
      const actualEarned = Number(
        (effectiveMinutes * RECEIVER_RATE_PER_MIN).toFixed(2),
      );
      const platformMargin = Number(
        Math.max(0, actualDebit - actualEarned).toFixed(2),
      );

      const historyUuid = uuidv4();
      const history = await tx.callHistory.create({
        data: {
          uuid: historyUuid,
          sessionId: session.id,
          callerId: session.callerId,
          receiverId: session.receiverId,
          startTime: session.acceptedAt,
          endTime: now,
          durationSeconds,
          billedMinutes,
          rateCaller: new Prisma.Decimal(CALLER_RATE_PER_MIN.toFixed(2)),
          rateReceiver: new Prisma.Decimal(RECEIVER_RATE_PER_MIN.toFixed(2)),
          amountDeducted: new Prisma.Decimal(actualDebit.toFixed(2)),
          amountEarned: new Prisma.Decimal(actualEarned.toFixed(2)),
          platformMargin: new Prisma.Decimal(platformMargin.toFixed(2)),
          status: "finalized",
        },
      });

      if (actualDebit > 0) {
        await WalletService.mutateBalance(tx, {
          userId: session.callerId,
          type: "call_debit",
          direction: "debit",
          amount: actualDebit,
          referenceType: "call",
          referenceId: history.id,
          referenceUuid: history.uuid,
          idempotencyKey: `call_debit:${session.uuid}`,
          metadata: {
            callUuid: session.uuid,
            durationSeconds,
            billedMinutes,
          },
          allowNegative: false,
        });
      }

      if (actualEarned > 0) {
        await WalletService.mutateBalance(tx, {
          userId: session.receiverId,
          type: "call_credit",
          direction: "credit",
          amount: actualEarned,
          referenceType: "call",
          referenceId: history.id,
          referenceUuid: history.uuid,
          idempotencyKey: `call_credit:${session.uuid}`,
          metadata: {
            callUuid: session.uuid,
            durationSeconds,
            billedMinutes,
          },
        });
      }

      return {
        alreadyEnded: false,
        session: updatedSession,
        history: {
          id: history.id,
          billedMinutes,
          amountDeducted: actualDebit.toFixed(2),
          amountEarned: actualEarned.toFixed(2),
        },
      };
    });

    clearCallHeartbeats(callUuid);

    if (!outcome.alreadyEnded) {
      const endPayload = {
        callUuid: outcome.session.uuid,
        status: outcome.session.status,
        reason,
        history: outcome.history,
      };
      emitToUser(outcome.session.callerId, "call:ended", endPayload);
      if (outcome.session.receiverId) {
        emitToUser(outcome.session.receiverId, "call:ended", endPayload);
        if (outcome.history && outcome.history.billedMinutes > 0) {
          TargetsService.evaluateUserCurrentMonthTargets(
            outcome.session.receiverId,
          ).catch((err) => {
            logger.warn({ err }, "[Targets] Post-call target evaluation failed");
          });
        }
      }
    }

    return {
      callUuid: outcome.session.uuid,
      status: outcome.session.status,
      endReason: outcome.session.endReason,
      history: outcome.history,
    };
  }

  static async getRoomToken(userId: number, callUuid: string) {
    const session = await prisma.callSession.findUnique({
      where: { uuid: callUuid },
    });
    if (!session) {
      throw new AppError(404, "CALL_NOT_FOUND", "Call session not found.");
    }
    if (session.callerId !== userId && session.receiverId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Not a participant of this call.");
    }
    const token = ZegoCloudService.generateRoomToken(String(userId));
    return {
      roomId: session.roomId,
      zegoAppId: env.ZEGO_APP_ID,
      zegoToken: token,
    };
  }

  static async getCallStatus(userId: number, callUuid: string) {
    const session = await prisma.callSession.findUnique({
      where: { uuid: callUuid },
      include: {
        caller: {
          select: { id: true, uuid: true, nickname: true, avatarUrl: true },
        },
        receiver: {
          select: { id: true, uuid: true, nickname: true, avatarUrl: true },
        },
      },
    });
    if (!session) {
      throw new AppError(404, "CALL_NOT_FOUND", "Call session not found.");
    }
    if (session.callerId !== userId && session.receiverId !== userId) {
      throw new AppError(403, "FORBIDDEN", "Not a participant of this call.");
    }
    return {
      callUuid: session.uuid,
      roomId: session.roomId,
      status: session.status,
      initiatedAt: session.initiatedAt,
      acceptedAt: session.acceptedAt,
      endedAt: session.endedAt,
      endReason: session.endReason,
      caller: session.caller,
      receiver: session.receiver,
    };
  }

  static async getCallHistory(
    userId: number,
    params: {
      limit?: number;
      offset?: number;
      direction?: string;
      search?: string;
      onlineOnly?: boolean;
    },
  ) {
    const take = Math.min(Math.max(params.limit || 20, 1), 100);
    const skip = Math.max(params.offset || 0, 0);
    const direction = params.direction || "all";
    const search = (params.search || "").trim();

    const andFilters: Prisma.CallHistoryWhereInput[] = [
      { OR: [{ callerId: userId }, { receiverId: userId }] },
    ];

    if (direction === "outgoing") {
      andFilters.push({ callerId: userId });
    } else if (direction === "incoming") {
      andFilters.push({ receiverId: userId });
    } else if (direction === "missed") {
      andFilters.push({ receiverId: userId, durationSeconds: 0 });
    } else if (direction === "starred") {
      andFilters.push({
        ratings: { some: { raterId: userId, rating: { gte: 4 } } },
      });
    }

    if (search) {
      andFilters.push({
        OR: [
          { caller: { nickname: { contains: search } } },
          { receiver: { nickname: { contains: search } } },
        ],
      });
    }

    if (params.onlineOnly) {
      andFilters.push({
        OR: [
          { callerId: userId, receiver: { isOnline: true } },
          { receiverId: userId, caller: { isOnline: true } },
        ],
      });
    }

    const where: Prisma.CallHistoryWhereInput = { AND: andFilters };

    const [rows, total] = await Promise.all([
      prisma.callHistory.findMany({
        where,
        include: {
          caller: {
            select: {
              id: true,
              uuid: true,
              nickname: true,
              avatarUrl: true,
              isOnline: true,
              lastSeenAt: true,
            },
          },
          receiver: {
            select: {
              id: true,
              uuid: true,
              nickname: true,
              avatarUrl: true,
              isOnline: true,
              lastSeenAt: true,
            },
          },
          ratings: {
            where: { raterId: userId },
            select: { id: true, rating: true },
            take: 1,
          },
        },
        orderBy: { startTime: "desc" },
        take,
        skip,
      }),
      prisma.callHistory.count({ where }),
    ]);

    const calls = rows.map((r) => {
      const isOutgoing = r.callerId === userId;
      const peer = isOutgoing ? r.receiver : r.caller;
      const myRating = r.ratings[0];

      return {
        id: r.id,
        uuid: r.uuid,
        direction: isOutgoing ? "outgoing" : "incoming",
        peerId: peer.id,
        peerUuid: peer.uuid,
        peerNickname: peer.nickname ?? "Unknown",
        peerAvatar: peer.avatarUrl,
        peerIsOnline: Boolean(peer.isOnline),
        peerLastSeenAt: peer.lastSeenAt ?? null,
        peerIsFemale: !isOutgoing,
        startTime: r.startTime,
        endTime: r.endTime,
        durationSeconds: r.durationSeconds,
        billedMinutes: r.billedMinutes,
        amount: isOutgoing
          ? r.amountDeducted.toFixed(2)
          : r.amountEarned.toFixed(2),
        status: r.status,
        myRating: myRating?.rating ?? null,
        myRatingId: myRating?.id ?? null,
      };
    });

    return {
      calls,
      total,
      limit: take,
      offset: skip,
      hasMore: skip + calls.length < total,
    };
  }
}
