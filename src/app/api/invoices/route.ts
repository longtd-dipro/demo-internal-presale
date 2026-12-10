import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

const Body = z.object({ orderId: z.number().int().positive(), title: z.string().trim().min(1).max(200), issueDate: z.string(), dueDate: z.string(), amount: z.number().int().positive() });

/** 請求書作成 (SC88) — 請求累計が受注金額を超えないこと */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, v.orderId) });
    if (!o) throw new ApiError(404, "受注が見つかりません");
    if (o.status !== "承認済") throw new ApiError(409, "受注承認前は請求できません");
    const r = await tx.execute<{ sum: string }>(sql`select coalesce(sum(amount),0) sum from invoices where order_id = ${o.id}`);
    if (Number(r.rows[0].sum) + v.amount > o.contractAmount) throw new ApiError(400, `請求累計が受注金額を超えます (請求残 ¥${(o.contractAmount - Number(r.rows[0].sum)).toLocaleString()})`);
    const code = await nextCode(tx, "invoices", "INV");
    const [row] = await tx.insert(s.invoices).values({ ...v, code, customerId: o.customerId, tax: Math.floor(v.amount * 0.1), status: "未発行" }).returning();
    await writeHistory(tx, "invoice", row.id, "登録", user.id, v);
    return row;
  });
});
