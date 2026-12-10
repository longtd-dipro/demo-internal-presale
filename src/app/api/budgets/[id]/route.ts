import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Item = z.object({
  workType: z.string().trim().min(1).max(50), costItem: z.string().trim().min(1).max(50), description: z.string().max(200).nullish(),
  vendorId: z.number().int().positive().nullish(), qty: z.number().min(0), unit: z.string().max(10).nullish(), unitPrice: z.number().int().min(0),
});
const Body = z.object({ reason: z.string().max(300).optional(), items: z.array(Item).max(500) });

/** 実行予算明細の保存 (下書き・差戻しのみ) — 金額 = 数量 × 単価 をサーバー側で再計算 */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const b = await tx.query.budgets.findFirst({ where: eq(s.budgets.id, id) });
    if (!b) throw notFound("実行予算");
    if (!["下書き", "差戻し"].includes(b.status)) throw new ApiError(409, `${b.status}の予算は編集できません`);
    await tx.delete(s.budgetItems).where(eq(s.budgetItems.budgetId, id));
    const items = v.items.map((it, i) => ({ ...it, qty: String(it.qty), budgetId: id, seq: i + 1, amount: Math.round(it.qty * it.unitPrice) }));
    if (items.length) await tx.insert(s.budgetItems).values(items);
    const total = items.reduce((a, x) => a + x.amount, 0);
    const [row] = await tx.update(s.budgets).set({ total, ...(v.reason ? { reason: v.reason } : {}) }).where(eq(s.budgets.id, id)).returning();
    await writeHistory(tx, "budget", id, "更新", user.id, { total: { from: b.total, to: total }, lines: items.length });
    return row;
  });
});

export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const b = await db.query.budgets.findFirst({ where: eq(s.budgets.id, id) });
  if (!b) throw notFound("実行予算");
  if (b.status !== "下書き") throw new ApiError(409, "下書きの版のみ削除できます");
  await db.delete(s.budgets).where(eq(s.budgets.id, id));
  await writeHistory(db, "budget", id, "削除", user.id, { version: b.version });
  return { ok: true };
});
