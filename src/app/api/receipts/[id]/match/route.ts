import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";

const Body = z.object({ invoiceId: z.number().int().positive() });

/** 入金消込: 入金を請求書に紐付け、入金済額・状態を更新 */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const { invoiceId } = await body(req, Body);
  return db.transaction(async (tx) => {
    const rc = await tx.query.receipts.findFirst({ where: eq(s.receipts.id, id) });
    if (!rc) throw notFound("入金");
    if (rc.invoiceId) throw new ApiError(409, "既に消込済みです");
    const inv = await tx.query.invoices.findFirst({ where: eq(s.invoices.id, invoiceId) });
    if (!inv) throw notFound("請求書");
    if (inv.status === "未発行") throw new ApiError(409, "未発行の請求書には消込できません");
    const total = inv.amount + inv.tax;
    const received = inv.received + rc.amount;
    if (received > total) throw new ApiError(400, `入金額が請求残 (¥${(total - inv.received).toLocaleString()}) を超えています`);
    await tx.update(s.receipts).set({ invoiceId, matchedAt: new Date() }).where(eq(s.receipts.id, id));
    await tx.update(s.invoices).set({ received, status: received >= total ? "入金済" : "一部入金" }).where(eq(s.invoices.id, invoiceId));
    await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "入金仕訳CSV", status: "正常", count: 1, message: `${inv.code} 普通預金/売掛金 ${rc.amount.toLocaleString()}円` });
    await writeHistory(tx, "invoice", invoiceId, "消込", user.id, { receipt: id, amount: rc.amount });
    return { ok: true, status: received >= total ? "入金済" : "一部入金" };
  });
}, { roles: ["ops", "ga_mgr", "ga"] });
