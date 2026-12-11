import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.discriminatedUnion("action", [
  // 注文書送付 (BtoB 対象外の発注先): PDF・紙で送付した記録
  z.object({ action: z.literal("sent"), method: z.enum(["PDF", "紙"]), date }),
  // 注文請書受領
  z.object({ action: z.literal("ack"), date, path: z.string().trim().max(300).nullish().transform((v) => v || null) }),
  // アズビル: JOB 専用注文番号・回答納期を確認して手配結果を確定
  z.object({ action: z.literal("arrange"), jobNo: z.string().trim().min(1, "JOB専用注文番号を入力してください").max(30), answeredDelivery: date }),
]);

/** 発注の後工程 (業務): 注文書送付 → 注文請書受領 / アズビル 納期・番号確認 */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const po = await tx.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, id) });
    if (!po) throw notFound("発注");
    if (po.status !== "承認済") throw new ApiError(409, "承認済の発注のみ処理できます");
    if (v.action === "sent") {
      if (po.sendStatus !== "対象外") throw new ApiError(409, "BtoB / WebEDI 対象の発注は送信ボタンから送付してください");
      await tx.update(s.purchaseOrders).set({ sentMethod: v.method, sentAt: v.date, sendStatus: "送信済" }).where(eq(s.purchaseOrders.id, id));
      await writeHistory(tx, "po", id, "注文書送付", user.id, { method: v.method, date: v.date });
      return { ok: true };
    }
    if (v.action === "ack") {
      if (po.sendStatus !== "送信済") throw new ApiError(409, "注文書の送付後に注文請書を受領してください");
      await tx.update(s.purchaseOrders).set({ ackStatus: "受領済", ackDate: v.date, ackPath: v.path }).where(eq(s.purchaseOrders.id, id));
      await writeHistory(tx, "po", id, "注文請書受領", user.id, { date: v.date, path: v.path });
      return { ok: true };
    }
    if (po.kind !== "アズビル発注") throw new ApiError(400, "アズビル発注のみ手配結果を確定できます");
    await tx.update(s.purchaseOrders).set({ jobNo: v.jobNo, answeredDelivery: v.answeredDelivery, deliveryDate: v.answeredDelivery, arrangedAt: new Date().toISOString().slice(0, 10) }).where(eq(s.purchaseOrders.id, id));
    await writeHistory(tx, "po", id, "手配結果確定", user.id, { jobNo: v.jobNo, answeredDelivery: v.answeredDelivery });
    return { ok: true };
  });
}, { roles: ["admin", "ops", "ga_mgr", "ga", "tech_mgr"] });
