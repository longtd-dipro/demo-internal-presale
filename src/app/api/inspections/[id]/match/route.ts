import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({
  vendorInvoiceAmount: z.number().int().min(0),
  note: z.string().trim().max(300).nullish().transform((v) => v || null),
});

/** 請求書照合 (業務): 仕入先の請求額と今回検収額を照合。一致 → 照合済 (支払対象) / 不一致 → 差異あり */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const ins = await tx.query.inspections.findFirst({ where: eq(s.inspections.id, id) });
    if (!ins) throw notFound("検収");
    if (ins.status !== "検収済") throw new ApiError(409, `${ins.status}の検収は照合できません`);
    if (ins.paymentId) throw new ApiError(409, "支払データ作成済のため照合をやり直せません");
    const matchStatus = v.vendorInvoiceAmount === ins.amount ? "照合済" : "差異あり";
    if (matchStatus === "差異あり" && !v.note) throw new ApiError(400, `請求額と検収額 (¥${ins.amount.toLocaleString("ja-JP")}) が一致しません。差異の理由・対応を入力してください`);
    await tx.update(s.inspections).set({ vendorInvoiceAmount: v.vendorInvoiceAmount, matchStatus, matchNote: v.note, matchedBy: user.id, matchedAt: new Date() }).where(eq(s.inspections.id, id));
    await writeHistory(tx, "inspection", id, "請求書照合", user.id, { ...v, matchStatus });
    return { matchStatus };
  });
}, { roles: ["admin", "ops", "ga_mgr", "ga"] });
