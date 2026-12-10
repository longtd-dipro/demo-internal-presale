import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";

const Body = z.object({ batchCode: z.string().min(1), action: z.enum(["confirm", "cancel"]) });

/** 支払データの確定 / 取消 (取消時は検収を未払に戻す) */
export const POST = route(async ({ req }) => {
  const { batchCode, action } = await body(req, Body);
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(s.payments).where(eq(s.payments.batchCode, batchCode));
    if (!rows.length) throw new ApiError(404, "支払データが見つかりません");
    if (rows.some((r) => r.status === "送信済")) throw new ApiError(409, "FBANK 送信済みのため変更できません");
    if (action === "confirm") {
      await tx.update(s.payments).set({ status: "確定" }).where(and(eq(s.payments.batchCode, batchCode)));
      return { ok: true };
    }
    for (const r of rows) await tx.update(s.inspections).set({ paymentId: null }).where(eq(s.inspections.paymentId, r.id));
    await tx.delete(s.payments).where(eq(s.payments.batchCode, batchCode));
    return { ok: true };
  });
}, { roles: ["ga_mgr", "ops"] });
