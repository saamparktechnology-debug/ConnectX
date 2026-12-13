import { Server as HTTPServer } from "node:http";
import { Server as SocketIOServer, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.util.js";

/**
 * Socket.IO transport for real-time call signaling.
 *
 * Rooms:
 *   - `user:<userId>`   — every authenticated socket for a given user
 *   - `role:admin`      — reserved for future admin live dashboards
 *
 * Events emitted by the server:
 *   - `call:incoming`   — { sessionUuid, roomId, callerNickname, callerAvatar, secondsUntilExpiry }
 *   - `call:accepted`   — { sessionUuid }
 *   - `call:rejected`   — { sessionUuid }
 *   - `call:ended`      — { sessionUuid, endReason }
 *   - `call:missed`     — { sessionUuid }
 *   - `wallet:updated`  — { balance }
 *   - `verification:updated` — { status, reason }
 *
 * Events received from the client:
 *   - `call:heartbeat`   — { sessionUuid } — periodic keep-alive from active call screen
 *   - `call:client-idle` — emitted on connect when the app boots/reconnects with no active call
 *
 * Auth:
 *   Client connects with `auth: { token }` where token is the JWT access token.
 *   Invalid → connection rejected.
 */

type JwtUser = {
  id: number;
  uuid: string;
  phone: string;
  gender: "male" | "female";
  role: "user" | "admin";
};

const DISCONNECT_GRACE_MS = 5_000;

let io: SocketIOServer | null = null;

// Active call heartbeats: sessionUuid -> Map<userId, lastSeenEpochMs>
const callHeartbeats = new Map<string, Map<number, number>>();

// Pending post-disconnect cleanup timers keyed by userId
const disconnectTimers = new Map<number, NodeJS.Timeout>();

export function recordCallHeartbeat(sessionUuid: string, userId: number): void {
  if (!sessionUuid || !userId) return;
  let peers = callHeartbeats.get(sessionUuid);
  if (!peers) {
    peers = new Map<number, number>();
    callHeartbeats.set(sessionUuid, peers);
  }
  peers.set(userId, Date.now());
}

export function getCallLastHeartbeat(
  sessionUuid: string,
  userId: number,
): number | null {
  return callHeartbeats.get(sessionUuid)?.get(userId) ?? null;
}

export function clearCallHeartbeats(sessionUuid: string): void {
  callHeartbeats.delete(sessionUuid);
}

async function endOrphanedCallsForUser(
  userId: number,
  options: { includeIncomingRinging: boolean; logTag: string },
): Promise<void> {
  const { pool } = await import("../config/database.js");

  const sql = options.includeIncomingRinging
    ? `SELECT uuid FROM call_sessions
        WHERE (caller_id = ? OR receiver_id = ?)
          AND status IN ('initiated','ringing','accepted')
        LIMIT 5`
    : `SELECT uuid FROM call_sessions
        WHERE (
          (caller_id = ? OR receiver_id = ?)
          AND status = 'accepted'
        ) OR (
          caller_id = ?
          AND status IN ('initiated','ringing')
        )
        LIMIT 5`;

  const params = options.includeIncomingRinging
    ? [userId, userId]
    : [userId, userId, userId];

  const [rows]: any = await pool.execute(sql, params);

  if (rows.length > 0) {
    const { CallsService } =
      await import("../modules/calls/calls.service.js");
    for (const r of rows) {
      logger.info(
        { userId, sessionUuid: r.uuid },
        `${options.logTag} — ending session`,
      );
      await CallsService.endCall(r.uuid, "network_drop").catch((err: any) => {
        logger.warn({ err, sessionUuid: r.uuid }, "failed to end session");
      });
    }
  }
}

export function initSocketServer(httpServer: HTTPServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    path: "/socket.io",
    transports: ["websocket", "polling"],
    // Detect abruptly killed mobile clients in ~8-14s instead of the 45s default
    pingInterval: 8_000,
    pingTimeout: 6_000,
  });

  // ── Auth middleware ──────────────────────────────────────────────
  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers?.authorization
          ?.toString()
          .replace("Bearer ", "") ??
          undefined);

      if (!token) return next(new Error("NO_TOKEN"));

      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtUser;
      (socket.data as { user: JwtUser }).user = payload;
      next();
    } catch {
      next(new Error("INVALID_TOKEN"));
    }
  });

  // ── Connection handler ───────────────────────────────────────────
  io.on("connection", (socket: Socket) => {
    const user = (socket.data as { user: JwtUser }).user;

    logger.info(
      { userId: user.id, socketId: socket.id, gender: user.gender },
      "[socket] user connected",
    );

    // Cancel any pending disconnect grace timer if user reconnected quickly
    const pendingTimer = disconnectTimers.get(user.id);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      disconnectTimers.delete(user.id);
    }

    // Personal room — for events addressed to this user
    socket.join(`user:${user.id}`);

    // Admin room (future dashboards)
    if (user.role === "admin") {
      socket.join("role:admin");
    }

    // Ack so the client knows it's connected
    socket.emit("connected", { userId: user.id, at: Date.now() });

    // Active-call heartbeat keep-alive
    socket.on("call:heartbeat", (payload?: { sessionUuid?: string }) => {
      if (payload?.sessionUuid) {
        recordCallHeartbeat(payload.sessionUuid, user.id);
      }
    });

    // Client booted / reconnected in idle state (no active call in app)
    // Immediately reconciles any orphaned accepted call left behind after app kill
    socket.on("call:client-idle", async () => {
      try {
        await endOrphanedCallsForUser(user.id, {
          includeIncomingRinging: false,
          logTag: "[socket] client reported idle with orphaned call",
        });
      } catch (err) {
        logger.warn(
          { err, userId: user.id },
          "[socket] client-idle cleanup failed",
        );
      }
    });

    socket.on("disconnect", (reason) => {
      logger.info(
        { userId: user.id, socketId: socket.id, reason },
        "[socket] user disconnected",
      );

      // If the user still has another active socket, do not tear down calls
      if (isUserConnected(user.id)) return;

      // Short grace period so brief Wi-Fi/cellular handoffs survive,
      // while swiped-away / killed apps are cleaned up within seconds.
      const existing = disconnectTimers.get(user.id);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(async () => {
        disconnectTimers.delete(user.id);
        if (isUserConnected(user.id)) return;

        try {
          await endOrphanedCallsForUser(user.id, {
            includeIncomingRinging: true,
            logTag: "[socket] user disconnected mid-call",
          });
        } catch (err) {
          logger.warn(
            { err, userId: user.id },
            "[socket] post-disconnect cleanup failed",
          );
        }
      }, DISCONNECT_GRACE_MS);

      disconnectTimers.set(user.id, timer);
    });
  });

  logger.info("[socket] Socket.IO server initialised");
  return io;
}

/**
 * Get the initialised socket server. Throws if called before initSocketServer.
 */
export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error(
      "Socket.IO server not initialised. Call initSocketServer first.",
    );
  }
  return io;
}

// ── Emit helpers ──────────────────────────────────────────────────

export function emitToUser(
  userId: number,
  event: string,
  payload: unknown,
): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function isUserConnected(userId: number): boolean {
  if (!io) return false;
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  return !!room && room.size > 0;
}
