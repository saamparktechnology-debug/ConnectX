import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";

export class RatingsService {
  static async getPendingForCaller(userId: number) {
    const recentCall = await prisma.callHistory.findFirst({
      where: {
        callerId: userId,
        durationSeconds: { gt: 0 },
        ratings: { none: { raterId: userId } },
      },
      include: {
        receiver: {
          select: { id: true, uuid: true, nickname: true, avatarUrl: true },
        },
      },
      orderBy: { endTime: "desc" },
    });

    if (!recentCall) return null;

    return {
      callId: recentCall.id,
      callUuid: recentCall.uuid,
      durationSeconds: recentCall.durationSeconds,
      endedAt: recentCall.endTime,
      receiver: recentCall.receiver,
    };
  }

  static async submitRating(
    raterId: number,
    callId: number,
    rating: number,
    review?: string,
  ) {
    const call = await prisma.callHistory.findUnique({
      where: { id: callId },
    });
    if (!call) {
      throw new AppError(404, "CALL_NOT_FOUND", "Call record not found.");
    }
    if (call.callerId !== raterId && call.receiverId !== raterId) {
      throw new AppError(403, "FORBIDDEN", "You did not participate in this call.");
    }

    const rateeId = call.callerId === raterId ? call.receiverId : call.callerId;
    const isFlagged = rating <= 2;

    const created = await prisma.ratingReview.upsert({
      where: { callId_raterId: { callId, raterId } },
      update: {
        rating,
        review: review?.trim() || null,
        isFlagged,
        flaggedReason: isFlagged ? "Auto-flagged low rating (<=2)" : null,
      },
      create: {
        callId,
        raterId,
        rateeId,
        rating,
        review: review?.trim() || null,
        isFlagged,
        flaggedReason: isFlagged ? "Auto-flagged low rating (<=2)" : null,
      },
    });

    return {
      id: created.id,
      callId: created.callId,
      rating: created.rating,
      review: created.review,
      isFlagged: created.isFlagged,
    };
  }
}
