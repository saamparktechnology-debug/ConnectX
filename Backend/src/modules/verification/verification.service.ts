import { v4 as uuidv4 } from "uuid";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../shared/errors.js";

export class VerificationService {
  static async submitVoice(
    userId: number,
    body: {
      voiceUrl: string;
      voiceDurationSec?: number;
      voiceMime?: string;
      voiceSizeBytes?: number;
    },
  ) {
    if (!body.voiceUrl) {
      throw new AppError(400, "MISSING_VOICE_URL", "voiceUrl is required.");
    }

    const submission = await prisma.$transaction(async (tx) => {
      const created = await tx.verificationSubmission.create({
        data: {
          uuid: uuidv4(),
          userId,
          voiceUrl: body.voiceUrl,
          voiceDurationSec: Number(body.voiceDurationSec || 5),
          voiceMime: body.voiceMime || "audio/m4a",
          voiceSizeBytes: Number(body.voiceSizeBytes || 0),
          status: "pending",
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { verificationStatus: "pending" },
      });

      return created;
    });

    return {
      id: submission.id,
      uuid: submission.uuid,
      status: submission.status,
      voiceUrl: submission.voiceUrl,
    };
  }

  static async reviewSubmission(
    adminId: number,
    submissionId: number,
    action: "approve" | "reject" | "approved" | "rejected",
    reasonCode?: string,
    reasonNote?: string,
  ) {
    const nextStatus =
      action === "approve" || action === "approved" ? "approved" : "rejected";

    const submission = await prisma.verificationSubmission.findUnique({
      where: { id: submissionId },
    });
    if (!submission) {
      throw new AppError(404, "SUBMISSION_NOT_FOUND", "Verification submission not found.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.verificationSubmission.update({
        where: { id: submission.id },
        data: {
          status: nextStatus,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReasonCode: nextStatus === "rejected" ? (reasonCode ?? null) : null,
          rejectionReasonNote: nextStatus === "rejected" ? (reasonNote ?? null) : null,
        },
      });

      await tx.user.update({
        where: { id: submission.userId },
        data: { verificationStatus: nextStatus },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId,
          action:
            nextStatus === "approved"
              ? "KYC_VOICE_APPROVED"
              : "KYC_VOICE_REJECTED",
          entityType: "verification_submission",
          entityId: String(submission.id),
          beforeState: { status: submission.status },
          afterState: {
            status: nextStatus,
            userId: submission.userId,
            reasonCode: reasonCode ?? null,
            reasonNote: reasonNote ?? null,
          },
        },
      });
    });

    return {
      id: submission.id,
      userId: submission.userId,
      status: nextStatus,
    };
  }
}
