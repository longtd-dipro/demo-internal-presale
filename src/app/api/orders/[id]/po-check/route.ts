import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { BILLING_OPS } from "@/lib/server/billing";

const Body = z.object({
  poMatch: z.enum(["一致", "差異あり"]),
  poMatchNote: z.string().trim().max(300).nullish().transform((v) => v || null),
  clientPoNo: z.string().trim().max(50).nullish().transform((v) => v || null),
  clientPoPath: z.string().trim().max(300).nullish().transform((v) => v || null),
  ackReturned: z.boolean().default(false),
});

/** 注文書照合 (業務): 承認済の受注と客先注文書を照合し、注文請書の返送を確認する */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  if (v.poMatch === "差異あり" && !v.poMatchNote) throw new ApiError(400, "差異の内容を入力してください");
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, id) });
    if (!o) throw notFound("受注");
    if (o.status !== "承認済") throw new ApiError(409, "受注承認後に注文書照合を行ってください");
    await tx.update(s.orders).set({ ...v, clientPoNo: v.clientPoNo ?? o.clientPoNo, clientPoPath: v.clientPoPath ?? o.clientPoPath, updatedAt: new Date() }).where(eq(s.orders.id, id));
    await writeHistory(tx, "order", id, "注文書照合", user.id, v);
    return { ok: true };
  });
}, { roles: BILLING_OPS });
