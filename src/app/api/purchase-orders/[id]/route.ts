import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { PoBody, budgetCheck } from "@/lib/server/po";

/** 発注伝票の修正 (下書き・差戻しのみ) */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, PoBody);
  const po = await db.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, id) });
  if (!po) throw notFound("発注");
  if (!["下書き", "差戻し"].includes(po.status)) throw new ApiError(409, `${po.status}の発注は修正できません`);
  const items = v.items.map((it, i) => ({ ...it, qty: String(it.qty), seq: i + 1, amount: Math.round(it.qty * it.unitPrice), poId: id }));
  const amount = items.reduce((a, x) => a + x.amount, 0);
  const check = await budgetCheck(v.orderId, v.costItem, amount, id);
  return db.transaction(async (tx) => {
    const { items: _i, ...head } = v;
    const [row] = await tx.update(s.purchaseOrders).set({ ...head, amount }).where(eq(s.purchaseOrders.id, id)).returning();
    await tx.delete(s.purchaseOrderItems).where(eq(s.purchaseOrderItems.poId, id));
    await tx.insert(s.purchaseOrderItems).values(items);
    await writeHistory(tx, "po", id, "更新", user.id, { amount: { from: po.amount, to: amount } });
    return { ...row, budgetCheck: check };
  });
});

export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const po = await db.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, id) });
  if (!po) throw notFound("発注");
  if (po.status !== "下書き") throw new ApiError(409, "下書きの発注のみ削除できます");
  await db.delete(s.purchaseOrders).where(eq(s.purchaseOrders.id, id));
  await writeHistory(db, "po", id, "削除", user.id);
  return { ok: true };
});
