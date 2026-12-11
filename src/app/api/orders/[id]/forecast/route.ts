import { and, eq } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { body, idOf, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

const Body = z.object({ plan: z.record(z.string(), z.number().int().min(0)), note: z.string().max(500).optional() });

/** SC25 原価予測: 費目別の「今後の予定」を保存 (工事ごとに 1 件) */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const orderId = idOf(params.id);
  const v = await body(req, Body);
  const amount = Object.values(v.plan).reduce((a, x) => a + x, 0);
  return db.transaction(async (tx) => {
    const ex = await tx.query.documents.findFirst({ where: and(eq(s.documents.kind, "cost_forecast"), eq(s.documents.orderId, orderId)) });
    if (ex) await tx.update(s.documents).set({ data: { plan: v.plan, note: v.note ?? "" }, amount, docDate: dayjs().format("YYYY-MM-DD"), updatedAt: new Date() }).where(eq(s.documents.id, ex.id));
    else await tx.insert(s.documents).values({ kind: "cost_forecast", code: await nextCode(tx, "documents", "FC"), title: "原価予測", orderId, amount, docDate: dayjs().format("YYYY-MM-DD"), data: { plan: v.plan, note: v.note ?? "" }, createdBy: user.id });
    await writeHistory(tx, "order", orderId, "原価予測更新", user.id, { plan: amount });
    return { ok: true };
  });
});
