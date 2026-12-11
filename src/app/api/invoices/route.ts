import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";
import { assertMonthOpen, billedTotal, InvoiceBody, isBillingOps } from "@/lib/server/billing";


/**
 * 請求書作成 (SC88) / 請求依頼
 *  - 業務・総務: 請求書を作成 (未発行)
 *  - 営業・技術など: 請求依頼 (依頼中) → 業務が内容を確認して受付 → 発行
 * 請求累計が受注金額を超えないこと
 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, InvoiceBody);
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, v.orderId) });
    if (!o) throw new ApiError(404, "受注が見つかりません");
    if (o.status !== "承認済") throw new ApiError(409, "受注承認前は請求できません");
    await assertMonthOpen(tx, v.issueDate);
    const billed = await billedTotal(tx, o.id);
    if (billed + v.amount > o.contractAmount) throw new ApiError(400, `請求累計が受注金額を超えます (請求残 ¥${(o.contractAmount - billed).toLocaleString("ja-JP")})`);
    const ops = isBillingOps(user.role);
    const code = await nextCode(tx, "invoices", "INV");
    const [row] = await tx.insert(s.invoices).values({
      ...v, code, customerId: o.customerId, tax: Math.floor(v.amount * 0.1),
      status: ops ? "未発行" : "依頼中", requestedBy: ops ? null : user.id, acceptedBy: ops ? user.id : null,
    }).returning();
    await writeHistory(tx, "invoice", row.id, ops ? "登録" : "請求依頼", user.id, v);
    return row;
  });
});
