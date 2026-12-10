import { and, eq } from "drizzle-orm";
import { PoBody, budgetCheck } from "@/lib/server/po";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

/** 発注入力 (SC16〜18) */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, PoBody);
  const vendor = await db.query.vendors.findFirst({ where: eq(s.vendors.id, v.vendorId) });
  if (!vendor) throw new ApiError(400, "発注先が見つかりません");
  if (vendor.status === "取引停止") throw new ApiError(400, "取引停止中の取引先には発注できません");
  if (v.kind === "アズビル発注" && !vendor.name.includes("アズビル")) throw new ApiError(400, "アズビル発注の発注先はアズビルを選択してください");
  const order = await db.query.orders.findFirst({ where: and(eq(s.orders.id, v.orderId)) });
  if (!order) throw new ApiError(400, "受注が見つかりません");
  if (order.completion === "完成") throw new ApiError(409, "完成済みの工事には発注できません");
  const items = v.items.map((it, i) => ({ ...it, qty: String(it.qty), seq: i + 1, amount: Math.round(it.qty * it.unitPrice) }));
  const amount = items.reduce((a, x) => a + x.amount, 0);
  const check = await budgetCheck(v.orderId, v.costItem, amount);
  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "purchase_orders", "PO");
    const { items: _i, ...head } = v;
    const [po] = await tx.insert(s.purchaseOrders).values({ ...head, code, amount, createdBy: user.id, sendStatus: vendor.btob || v.kind === "アズビル発注" ? "未送信" : "対象外" }).returning();
    await tx.insert(s.purchaseOrderItems).values(items.map((it) => ({ ...it, poId: po.id })));
    await writeHistory(tx, "po", po.id, "登録", user.id, { amount, vendor: vendor.name });
    return { ...po, budgetCheck: check };
  });
});
