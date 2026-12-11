import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({
  batchCode: z.string().min(1), action: z.enum(["confirm", "cancel", "paid"]),
  bankResult: z.string().trim().max(300).optional(), paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** 支払データの確定 / 取消 (取消時は検収を未払に戻す) / 銀行結果確認 → 支払済 */
export const POST = route(async ({ req, user }) => {
  const { batchCode, action, bankResult, paidAt } = await body(req, Body);
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(s.payments).where(eq(s.payments.batchCode, batchCode));
    if (!rows.length) throw new ApiError(404, "支払データが見つかりません");
    if (action === "paid") {
      // FB データ出力 (送信済) 後、銀行の振込結果を確認して支払済にする
      if (rows.some((r) => r.status !== "送信済")) throw new ApiError(409, "FBANK 送信済の支払データのみ支払済にできます");
      if (!bankResult) throw new ApiError(400, "銀行の振込結果 (確認内容) を入力してください");
      await tx.update(s.payments).set({ status: "支払済", bankResult, paidAt: paidAt ?? new Date().toISOString().slice(0, 10) }).where(eq(s.payments.batchCode, batchCode));
      await writeHistory(tx, "payment", rows[0].id, "支払済", user.id, { batchCode, bankResult });
      return { ok: true };
    }
    if (rows.some((r) => ["送信済", "支払済"].includes(r.status))) throw new ApiError(409, "FBANK 送信済みのため変更できません");
    if (action === "confirm") {
      await tx.update(s.payments).set({ status: "確定" }).where(and(eq(s.payments.batchCode, batchCode)));
      return { ok: true };
    }
    for (const r of rows) await tx.update(s.inspections).set({ paymentId: null }).where(eq(s.inspections.paymentId, r.id));
    await tx.delete(s.payments).where(eq(s.payments.batchCode, batchCode));
    return { ok: true };
  });
}, { roles: ["ga_mgr", "ops"] });
