import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { verifyAccessToken } from "../shared/jwt.js";
import { prisma } from "../config/prisma.js";
import { logger } from "../shared/logger.js";
import { CallsService } from "../modules/calls/calls.service.js";

let io: SocketIOServer | null = null;

// Track active heartbeats: callUuid -> Map<userId, timestampMs>
const callHeartbeats = new Map<string, Map<number, number>>();
// Grace timers for socket disconnects so brief network blips don't kill calls
const disconnectTimers = new Map<number, NodeJS.Timeout>();
const DISCONNECT_GRACE_MS = 5000;

export function recordCallHeartbeat(callUuid: string, userId: number): void {
  let map = callHeartbeats.get(callUuid);
  if (!map) {
    map = new Map<number, number>();
    callHeartbeats.set(callUuid, map);
  }
  map.set(userId, Date.now());
}

export function getLastHeartbeat(
  callUuid: string,
  userId: number,
): number | undefined {
  return callHeartbeats.get(callUuid)?.get(userId);
}

export function clearCallHeartbeats(callUuid: string): void {
  callHeartbeats.delete(callUuid);
}

export function emitToUser(userId: number, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function emitToAdmins(event: string, payload: unknown): void {
  if (!io) return;
  io.to("role:admin").emit(event, payload);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: { origin: "*", methods: ["GET", "POST"] },
    pingInterval: 8000,
    pingTimeout: 6000,
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "") ??
          "");
      if (!token) {
        return next(new Error("UNAUTHORIZED"));
      }
      const payload = verifyAccessToken(token);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error("INVALID_TOKEN"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const user = socket.data.user as { id: number; role: string; gender?: string };
    if (!user) {
      socket.disconnect();
      return;
    }

    if (user.role === "admin") {
      socket.join("role:admin");
      logger.debug({ adminId: user.id }, "[Socket] Admin connected");
      return;
    }

    const userId = user.id;
    socket.join(`user:${userId}`);

    // Cancel any pending disconnect grace timer
    const pendingTimer = disconnectTimers.get(userId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      disconnectTimers.delete(userId);
    }

    // Update lastSeenAt on connect
    prisma.user
      .update({
        where: { id: userId },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});

    socket.on("call:heartbeat", (data: { callUuid?: string }) => {
      if (data?.callUuid) {
        recordCallHeartbeat(data.callUuid, userId);
      }
    });

    socket.on("call:client-idle", async (data: { callUuid?: string }) => {
      if (data?.callUuid) {
        try {
          await CallsService.endCall(data.callUuid, "client_idle");
        } catch (err) {
          logger.warn({ err, callUuid: data.callUuid }, "[Socket] client-idle end failed");
        }
      }
    });

    socket.on("disconnect", () => {
      const room = io?.sockets.adapter.rooms.get(`user:${userId}`);
      if (room && room.size > 0) return;

      const timer = setTimeout(async () => {
        disconnectTimers.delete(userId);
        const stillConnected = io?.sockets.adapter.rooms.get(`user:${userId}`);
        if (stillConnected && stillConnected.size > 0) return;

        try {
          await prisma.user.update({
            where: { id: userId },
            data: { lastSeenAt: new Date() },
          });

          // End any accepted calls where this user dropped offline
          const activeCalls = await prisma.callSession.findMany({
            where: {
              status: "accepted",
              OR: [{ callerId: userId }, { receiverId: userId }],
            },
            select: { uuid: true },
          });

          for (const call of activeCalls) {
            await CallsService.endCall(call.uuid, "peer_disconnected").catch(
              () => {},
            );
          }
        } catch (err) {
          logger.warn({ err, userId }, "[Socket] disconnect cleanup failed");
        }
      }, DISCONNECT_GRACE_MS);

      disconnectTimers.set(userId, timer);
    });
  });

  logger.info("[Socket] Socket.IO server initialized");
  return io;
}
