import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { BILLING_OPS } from "@/lib/server/billing";

const Body = z.object({ note: z.string().trim().max(300).nullish().transform((v) => v || null) });

/** 連携結果確認: 会計側への取込結果を確認して記録する */
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const { note } = await body(req, Body);
  const c = await db.query.salesClosings.findFirst({ where: eq(s.salesClosings.id, id) });
  if (!c) throw notFound("売上月締");
  if (c.status === "連携確認済") throw new ApiError(409, "既に連携結果を確認済みです");
  await db.update(s.salesClosings).set({ status: "連携確認済", linkCheckedBy: user.id, linkCheckedAt: new Date(), linkNote: note }).where(eq(s.salesClosings.id, id));
  await writeHistory(db, "sales_closing", id, "連携確認", user.id, { note });
  return { ok: true };
}, { roles: BILLING_OPS });

/** 月締の取消 (連携結果の確認前のみ・総務課長) */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  return db.transaction(async (tx) => {
    const c = await tx.query.salesClosings.findFirst({ where: eq(s.salesClosings.id, id) });
    if (!c) throw notFound("売上月締");
    if (c.status !== "締め済") throw new ApiError(409, "連携結果を確認済みの月締は取消できません");
    await tx.update(s.invoices).set({ closingId: null }).where(eq(s.invoices.closingId, id));
    await tx.delete(s.salesClosings).where(eq(s.salesClosings.id, id));
    await writeHistory(tx, "sales_closing", id, "月締取消", user.id, { month: c.month });
    return { ok: true };
  });
}, { roles: ["admin", "ga_mgr"] });
