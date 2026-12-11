import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

/** rate: 出来高率(累計%) / amount: 今回検収額を直接 (査定額・数量から算出) — どちらか一方 */
const Body = z.object({ poId: z.number().int().positive(), inspectDate: z.string(), rate: z.number().int().min(1).max(100).optional(), amount: z.number().int().positive().optional() });

/** 検収入力 (SC38): 出来高率(累計%) から今回検収額を算出 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const po = await tx.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, v.poId) });
    if (!po) throw new ApiError(404, "発注が見つかりません");
    if (po.status !== "承認済") throw new ApiError(409, "承認済の発注のみ検収できます");
    const prev = await tx.execute<{ rate: number | null; amt: string }>(sql`select max(rate) rate, coalesce(sum(amount),0) amt from inspections where po_id = ${po.id} and status = '検収済'`);
    const prevRate = Number(prev.rows[0].rate ?? 0), prevAmt = Number(prev.rows[0].amt);
    let rate: number, amount: number;
    if (v.amount !== undefined) {
      if (prevAmt + v.amount > po.amount) throw new ApiError(400, `検収累計が発注金額を超えます (残 ¥${(po.amount - prevAmt).toLocaleString("ja-JP")})`);
      amount = v.amount;
      rate = Math.min(100, Math.round(((prevAmt + amount) / po.amount) * 100));
    } else {
      if (!v.rate) throw new ApiError(400, "出来高率または検収額を入力してください");
      if (v.rate <= prevRate) throw new ApiError(400, `出来高率は前回 (${prevRate}%) より大きい値を入力してください`);
      rate = v.rate;
      amount = Math.round((po.amount * v.rate) / 100) - prevAmt;
    }
    const code = await nextCode(tx, "inspections", "IN");
    const [row] = await tx.insert(s.inspections).values({ code, poId: po.id, inspectDate: v.inspectDate, inspectMonth: dayjs(v.inspectDate).format("YYYY-MM"), rate, amount, createdBy: user.id }).returning();
    await writeHistory(tx, "inspection", row.id, "登録", user.id, { po: po.code, rate, amount });
    return row;
  });
});
