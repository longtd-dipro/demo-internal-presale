import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, idOf, notFound, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";
import { assertMonthOpen, BILLING_OPS } from "@/lib/server/billing";

/** 請求書発行 (業務) → 売上計上 (売上月締の対象) */
export const POST = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  return db.transaction(async (tx) => {
    const inv = await tx.query.invoices.findFirst({ where: eq(s.invoices.id, id) });
    if (!inv) throw notFound("請求書");
    if (inv.status === "依頼中") throw new ApiError(409, "請求依頼を受付してから発行してください");
    if (inv.status !== "未発行") throw new ApiError(409, "既に発行済みです");
    await assertMonthOpen(tx, inv.issueDate);
    await tx.update(s.invoices).set({ status: "発行済" }).where(eq(s.invoices.id, id));
    await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "売上仕訳CSV", status: "正常", count: 1, message: `${inv.code} 売掛金/完成工事高 ${inv.amount.toLocaleString("ja-JP")}円` });
    await writeHistory(tx, "invoice", id, "発行", user.id);
    return { ok: true };
  });
}, { roles: BILLING_OPS });
