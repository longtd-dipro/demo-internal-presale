import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({
  employeeId: z.number().int().positive().optional(),
  cells: z.array(z.object({ orderId: z.number().int().positive(), workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hours: z.number().min(0).max(24), overtime: z.number().min(0).max(12).default(0) })).max(500),
});

/** 出面入力 (SC68): 週単位のグリッドを保存 (下書きのみ上書き、0時間は削除) */
export const PUT = route(async ({ req, user }) => {
  const v = await body(req, Body);
  const employeeId = v.employeeId && ["admin", "tech_mgr"].includes(user.role) ? v.employeeId : user.id;
  return db.transaction(async (tx) => {
    const dates = [...new Set(v.cells.map((c) => c.workDate))];
    const existing = dates.length ? await tx.select().from(s.attendances).where(and(eq(s.attendances.employeeId, employeeId), inArray(s.attendances.workDate, dates))) : [];
    let saved = 0;
    for (const c of v.cells) {
      const ex = existing.find((e) => e.orderId === c.orderId && e.workDate === c.workDate);
      if (ex && (ex.status !== "下書き" || ex.closed)) continue; // 申請中・承認済・月締め済は変更不可
      if (c.hours + c.overtime === 0) { if (ex) await tx.delete(s.attendances).where(eq(s.attendances.id, ex.id)); continue; }
      if (c.hours + c.overtime > 24) throw new ApiError(400, `${c.workDate} の時間が24時間を超えています`);
      if (ex) await tx.update(s.attendances).set({ hours: String(c.hours), overtime: String(c.overtime) }).where(eq(s.attendances.id, ex.id));
      else await tx.insert(s.attendances).values({ employeeId, orderId: c.orderId, workDate: c.workDate, hours: String(c.hours), overtime: String(c.overtime) });
      saved++;
    }
    // 1日の合計チェック
    const all = dates.length ? await tx.select().from(s.attendances).where(and(eq(s.attendances.employeeId, employeeId), inArray(s.attendances.workDate, dates))) : [];
    for (const d of dates) {
      const h = all.filter((a) => a.workDate === d).reduce((x, a) => x + Number(a.hours) + Number(a.overtime), 0);
      if (h > 24) throw new ApiError(400, `${d} の合計が24時間を超えています`);
    }
    await writeHistory(tx, "attendance", employeeId, "更新", user.id, { cells: saved });
    return { saved };
  });
});
