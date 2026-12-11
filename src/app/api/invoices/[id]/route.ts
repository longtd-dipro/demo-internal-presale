import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { assertMonthOpen, billedTotal, InvoiceBody, isBillingOps } from "@/lib/server/billing";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }), // 業務: 請求依頼を受付 → 未発行
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(1, "差戻し理由を入力してください").max(300) }), // 業務: 差戻し
  z.object({ action: z.literal("resubmit"), data: InvoiceBody.omit({ orderId: true }) }), // 依頼者: 修正して再依頼
]);

/** 請求依頼の受付・差戻し・再依頼 */
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const inv = await tx.query.invoices.findFirst({ where: eq(s.invoices.id, id) });
    if (!inv) throw notFound("請求書");
    const ops = isBillingOps(user.role);
    if (v.action === "accept" || v.action === "reject") {
      if (!ops) throw new ApiError(403, "請求依頼の受付は業務・総務のみ可能です");
      if (inv.status !== "依頼中") throw new ApiError(409, `${inv.status}の請求は${v.action === "accept" ? "受付" : "差戻し"}できません`);
      if (v.action === "accept") {
        await assertMonthOpen(tx, inv.issueDate);
        await tx.update(s.invoices).set({ status: "未発行", acceptedBy: user.id, rejectReason: null }).where(eq(s.invoices.id, id));
        await writeHistory(tx, "invoice", id, "受付", user.id);
        return { status: "未発行" };
      }
      await tx.update(s.invoices).set({ status: "差戻し", rejectReason: v.reason }).where(eq(s.invoices.id, id));
      await writeHistory(tx, "invoice", id, "差戻し", user.id, { reason: v.reason });
      return { status: "差戻し" };
    }
    // 再依頼
    if (inv.status !== "差戻し") throw new ApiError(409, "差戻しの請求依頼のみ再依頼できます");
    if (inv.requestedBy !== user.id && !ops) throw new ApiError(403, "依頼者本人のみ再依頼できます");
    const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, inv.orderId) });
    await assertMonthOpen(tx, v.data.issueDate);
    const billed = await billedTotal(tx, inv.orderId, id);
    if (o && billed + v.data.amount > o.contractAmount) throw new ApiError(400, `請求累計が受注金額を超えます (請求残 ¥${(o.contractAmount - billed).toLocaleString("ja-JP")})`);
    await tx.update(s.invoices).set({ ...v.data, tax: Math.floor(v.data.amount * 0.1), status: "依頼中", rejectReason: null }).where(eq(s.invoices.id, id));
    await writeHistory(tx, "invoice", id, "再依頼", user.id, v.data);
    return { status: "依頼中" };
  });
});

/** 取消: 発行前 (依頼中・差戻し・未発行) の請求のみ */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const inv = await db.query.invoices.findFirst({ where: eq(s.invoices.id, id) });
  if (!inv) throw notFound("請求書");
  if (!["依頼中", "差戻し", "未発行"].includes(inv.status)) throw new ApiError(409, "発行済の請求書は取消できません");
  if (!isBillingOps(user.role) && inv.requestedBy !== user.id) throw new ApiError(403, "依頼者本人または業務のみ取消できます");
  await db.delete(s.invoices).where(eq(s.invoices.id, id));
  await writeHistory(db, "invoice", id, "取消", user.id, { code: inv.code });
  return { ok: true };
});
