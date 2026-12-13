import { pool } from "../../config/database.js";
import { AppError } from "../../middleware/error.middleware.js";
import { WalletService } from "../wallet/wallet.service.js";
import { emitToUser } from "../../socket/socket.server.js";
import { logger } from "../../utils/logger.util.js";

export interface GlobalTargetRow {
  id: number;
  title: string;
  period_year: number;
  period_month: number;
  target_minutes: number;
  prize_amount: string;
  is_active: number;
  notes: string | null;
  created_at: Date;
}

export class TargetsService {
  /** Admin: create or update a global monthly target tier. */
  public static async upsertGlobalTarget(
    adminId: number,
    payload: {
      id?: number;
      title?: string;
      periodYear: number;
      periodMonth: number;
      targetMinutes: number;
      prizeAmount: number;
      isActive?: boolean;
      notes?: string;
    },
  ) {
    const {
      id,
      title,
      periodYear,
      periodMonth,
      targetMinutes,
      prizeAmount,
      isActive = true,
      notes,
    } = payload;

    if (periodMonth < 1 || periodMonth > 12) {
      throw new AppError(400, "INVALID_MONTH", "Month must be 1–12.");
    }
    if (targetMinutes <= 0) {
      throw new AppError(400, "INVALID_TARGET", "Target minutes must be > 0.");
    }
    if (prizeAmount <= 0) {
      throw new AppError(400, "INVALID_PRIZE", "Prize amount must be > 0.");
    }

    const resolvedTitle =
      title?.trim() || `${targetMinutes} Mins Monthly Challenge`;

    if (id) {
      await pool.execute(
        `UPDATE global_targets
            SET title = ?,
                period_year = ?,
                period_month = ?,
                target_minutes = ?,
                prize_amount = ?,
                is_active = ?,
                notes = ?,
                updated_at = NOW(3)
          WHERE id = ?`,
        [
          resolvedTitle,
          periodYear,
          periodMonth,
          targetMinutes,
          prizeAmount,
          isActive ? 1 : 0,
          notes ?? null,
          id,
        ],
      );
      return this.getGlobalTargetById(id);
    }

    await pool.execute(
      `INSERT INTO global_targets
         (title, period_year, period_month, target_minutes, prize_amount, is_active, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title          = VALUES(title),
         prize_amount   = VALUES(prize_amount),
         is_active      = VALUES(is_active),
         notes          = VALUES(notes),
         updated_at     = NOW(3)`,
      [
        resolvedTitle,
        periodYear,
        periodMonth,
        targetMinutes,
        prizeAmount,
        isActive ? 1 : 0,
        notes ?? null,
        adminId,
      ],
    );

    const [rows]: any = await pool.execute(
      `SELECT id FROM global_targets
        WHERE period_year = ? AND period_month = ? AND target_minutes = ?
        LIMIT 1`,
      [periodYear, periodMonth, targetMinutes],
    );
    return this.getGlobalTargetById(rows[0].id);
  }

  public static async getGlobalTargetById(targetId: number) {
    const [rows]: any = await pool.execute(
      `SELECT * FROM global_targets WHERE id = ? LIMIT 1`,
      [targetId],
    );
    if (!rows.length) {
      throw new AppError(404, "TARGET_NOT_FOUND", "Target not found.");
    }
    const r: GlobalTargetRow = rows[0];
    return {
      id: r.id,
      title: r.title,
      periodYear: r.period_year,
      periodMonth: r.period_month,
      targetMinutes: r.target_minutes,
      prizeAmount: r.prize_amount,
      isActive: Boolean(r.is_active),
      notes: r.notes,
      createdAt: r.created_at,
    };
  }

  /** Female user reads her current monthly target progress. */
  public static async getMyTarget(
    userId: number,
    year?: number,
    month?: number,
  ) {
    const now = new Date();
    const y = year ?? now.getUTCFullYear();
    const m = month ?? now.getUTCMonth() + 1;

    const [tiers]: any = await pool.execute(
      `SELECT * FROM global_targets
        WHERE period_year = ? AND period_month = ? AND is_active = 1
        ORDER BY target_minutes ASC`,
      [y, m],
    );
    if (!tiers.length) return null;

    const [progressRows]: any = await pool.execute(
      `SELECT COALESCE(SUM(ch.billed_minutes), 0) AS total_minutes
         FROM calls_history ch
        WHERE ch.receiver_id = ?
          AND ch.status = 'finalized'
          AND YEAR(ch.end_time) = ?
          AND MONTH(ch.end_time) = ?`,
      [userId, y, m],
    );
    const achievedMinutes = Number(progressRows[0]?.total_minutes ?? 0);

    const [awardRows]: any = await pool.execute(
      `SELECT target_id, prize_amount, awarded_at
         FROM female_target_awards
        WHERE user_id = ? AND period_year = ? AND period_month = ?`,
      [userId, y, m],
    );
    const awardedMap = new Map<
      number,
      { prizeAmount: string; awardedAt: Date }
    >(
      awardRows.map((a: any) => [
        Number(a.target_id),
        { prizeAmount: a.prize_amount, awardedAt: a.awarded_at },
      ]),
    );

    const mappedTiers = tiers.map((t: GlobalTargetRow) => {
      const award = awardedMap.get(Number(t.id)) ?? null;
      return {
        id: t.id,
        title: t.title,
        targetMinutes: t.target_minutes,
        prizeAmount: t.prize_amount,
        notes: t.notes,
        isComplete: achievedMinutes >= t.target_minutes,
        progressPercent: Math.min(
          100,
          Math.round((achievedMinutes / t.target_minutes) * 100),
        ),
        awarded: award,
      };
    });

    // Primary focus tier: first uncompleted tier, or the highest tier if all completed
    const activeTier =
      mappedTiers.find((t: any) => !t.isComplete) ??
      mappedTiers[mappedTiers.length - 1];

    return {
      id: activeTier.id,
      title: activeTier.title,
      periodYear: y,
      periodMonth: m,
      achievedMinutes,
      targetMinutes: activeTier.targetMinutes,
      prizeAmount: activeTier.prizeAmount,
      notes: activeTier.notes,
      isComplete: activeTier.isComplete,
      progressPercent: activeTier.progressPercent,
      awarded: activeTier.awarded,
      tiers: mappedTiers,
    };
  }

  /**
   * Credit a single (user, target, year, month) award idempotently to the user's wallet.
   */
  private static async creditTargetPrize(
    userId: number,
    target: GlobalTargetRow,
    achievedMinutes: number,
  ): Promise<boolean> {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [existing]: any = await conn.execute(
        `SELECT id FROM female_target_awards
          WHERE user_id = ? AND target_id = ? AND period_year = ? AND period_month = ?
          FOR UPDATE`,
        [userId, target.id, target.period_year, target.period_month],
      );
      if (existing.length > 0) {
        await conn.commit();
        return false;
      }

      const prize = parseFloat(target.prize_amount);
      const { transactionUuid } = await WalletService.mutateBalance(conn, {
        userId,
        type: "admin_adjustment",
        direction: "credit",
        amount: prize,
        referenceType: "admin_adjustment",
        referenceId: target.id,
        idempotencyKey: `target-award:${userId}:${target.id}:${target.period_year}-${target.period_month}`,
        metadata: {
          kind: "monthly_target_prize",
          targetId: target.id,
          targetTitle: target.title,
          targetMinutes: target.target_minutes,
          achievedMinutes,
          period: `${target.period_year}-${String(target.period_month).padStart(2, "0")}`,
        },
      });

      const [txnRows]: any = await conn.execute(
        `SELECT id FROM wallet_transactions WHERE uuid = ?`,
        [transactionUuid],
      );

      await conn.execute(
        `INSERT INTO female_target_awards
           (target_id, user_id, period_year, period_month, achieved_minutes, prize_amount, txn_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          target.id,
          userId,
          target.period_year,
          target.period_month,
          achievedMinutes,
          prize.toFixed(2),
          txnRows[0].id,
        ],
      );

      await conn.commit();

      emitToUser(userId, "target:awarded", {
        periodYear: target.period_year,
        periodMonth: target.period_month,
        achievedMinutes,
        prizeAmount: prize.toFixed(2),
      });

      return true;
    } catch (err) {
      await conn.rollback();
      logger.error({ err, userId, targetId: target.id }, "target award failed");
      return false;
    } finally {
      conn.release();
    }
  }

  /**
   * Call immediately after a call ends for the female receiver so achieved targets
   * credit her wallet right away.
   */
  public static async evaluateAndAwardUser(userId: number) {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;

    const [targets]: any = await pool.execute(
      `SELECT * FROM global_targets
        WHERE period_year = ? AND period_month = ? AND is_active = 1
        ORDER BY target_minutes ASC`,
      [year, month],
    );
    if (!targets.length) return;

    const [progressRows]: any = await pool.execute(
      `SELECT COALESCE(SUM(ch.billed_minutes), 0) AS total_minutes
         FROM calls_history ch
        WHERE ch.receiver_id = ?
          AND ch.status = 'finalized'
          AND YEAR(ch.end_time) = ?
          AND MONTH(ch.end_time) = ?`,
      [userId, year, month],
    );
    const achieved = Number(progressRows[0]?.total_minutes ?? 0);

    for (const target of targets as GlobalTargetRow[]) {
      if (achieved >= target.target_minutes) {
        await this.creditTargetPrize(userId, target, achieved);
      }
    }
  }

  /** Batch sweep for all female users in a given (year, month). */
  public static async awardCompletedTargets(year: number, month: number) {
    const [targets]: any = await pool.execute(
      `SELECT * FROM global_targets
        WHERE period_year = ? AND period_month = ? AND is_active = 1
        ORDER BY target_minutes ASC`,
      [year, month],
    );
    if (!targets.length) {
      return { year, month, awarded: 0, totalTargets: 0 };
    }

    const minMinutes = Math.min(
      ...targets.map((t: GlobalTargetRow) => t.target_minutes),
    );

    const [qualifiers]: any = await pool.execute(
      `SELECT ch.receiver_id AS user_id,
              COALESCE(SUM(ch.billed_minutes), 0) AS achieved_minutes
         FROM calls_history ch
         INNER JOIN users u ON u.id = ch.receiver_id
        WHERE u.gender = 'female'
          AND u.deleted_at IS NULL
          AND ch.status = 'finalized'
          AND YEAR(ch.end_time) = ?
          AND MONTH(ch.end_time) = ?
        GROUP BY ch.receiver_id
       HAVING achieved_minutes >= ?`,
      [year, month, minMinutes],
    );

    let awarded = 0;
    for (const row of qualifiers) {
      const userId = Number(row.user_id);
      const achieved = Number(row.achieved_minutes);
      for (const target of targets as GlobalTargetRow[]) {
        if (achieved >= target.target_minutes) {
          const ok = await this.creditTargetPrize(userId, target, achieved);
          if (ok) awarded++;
        }
      }
    }

    logger.info({ year, month, awarded }, "global targets awarded");
    return { year, month, awarded, totalTargets: targets.length };
  }

  /** Admin listing: global targets for a month + female leaderboard progress. */
  public static async listByPeriod(year: number, month: number) {
    const [targets]: any = await pool.execute(
      `SELECT gt.*,
              (SELECT COUNT(*) FROM female_target_awards a WHERE a.target_id = gt.id) AS achievers_count,
              (SELECT COALESCE(SUM(a.prize_amount), 0) FROM female_target_awards a WHERE a.target_id = gt.id) AS total_paid
         FROM global_targets gt
        WHERE gt.period_year = ? AND gt.period_month = ?
        ORDER BY gt.target_minutes ASC`,
      [year, month],
    );

    const [participants]: any = await pool.execute(
      `SELECT u.id AS user_id,
              u.public_id,
              u.nickname,
              u.phone,
              COALESCE(SUM(ch.billed_minutes), 0) AS achieved_minutes,
              (SELECT COUNT(*) FROM female_target_awards a
                WHERE a.user_id = u.id AND a.period_year = ? AND a.period_month = ?) AS awards_count,
              (SELECT COALESCE(SUM(a.prize_amount), 0) FROM female_target_awards a
                WHERE a.user_id = u.id AND a.period_year = ? AND a.period_month = ?) AS prize_earned
         FROM users u
         LEFT JOIN calls_history ch
           ON ch.receiver_id = u.id
          AND ch.status = 'finalized'
          AND YEAR(ch.end_time) = ?
          AND MONTH(ch.end_time) = ?
        WHERE u.gender = 'female' AND u.deleted_at IS NULL
        GROUP BY u.id
        ORDER BY achieved_minutes DESC, u.id ASC
        LIMIT 100`,
      [year, month, year, month, year, month],
    );

    return {
      periodYear: year,
      periodMonth: month,
      targets: targets.map((r: any) => ({
        id: r.id,
        title: r.title,
        periodYear: r.period_year,
        periodMonth: r.period_month,
        targetMinutes: r.target_minutes,
        prizeAmount: r.prize_amount,
        isActive: Boolean(r.is_active),
        notes: r.notes,
        achieversCount: Number(r.achievers_count ?? 0),
        totalPaid: String(r.total_paid ?? "0.00"),
        createdAt: r.created_at,
      })),
      participants: participants.map((p: any) => ({
        userId: p.user_id,
        publicId: p.public_id,
        nickname: p.nickname,
        phone: p.phone,
        achievedMinutes: Number(p.achieved_minutes ?? 0),
        awardsCount: Number(p.awards_count ?? 0),
        prizeEarned: String(p.prize_earned ?? "0.00"),
      })),
    };
  }

  public static async deleteTarget(targetId: number) {
    const [award]: any = await pool.execute(
      `SELECT id FROM female_target_awards WHERE target_id = ? LIMIT 1`,
      [targetId],
    );
    if (award.length > 0) {
      throw new AppError(
        409,
        "ALREADY_AWARDED",
        "Cannot delete — prizes have already been awarded for this target. Deactivate it instead.",
      );
    }

    const [result]: any = await pool.execute(
      `DELETE FROM global_targets WHERE id = ?`,
      [targetId],
    );
    if (result.affectedRows === 0) {
      throw new AppError(404, "TARGET_NOT_FOUND", "Target not found.");
    }
    return { deleted: true };
  }
}
