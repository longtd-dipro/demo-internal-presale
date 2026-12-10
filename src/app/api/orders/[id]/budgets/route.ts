import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({ reason: z.string().trim().min(1, "変更理由を入力してください").max(300) });

/** 実行予算の新しい版を作成 (最新版の明細をコピー) */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const orderId = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, orderId) });
    if (!o) throw notFound("受注");
    const latest = await tx.query.budgets.findFirst({ where: eq(s.budgets.orderId, orderId), orderBy: desc(s.budgets.version) });
    if (latest && ["下書き", "承認待ち", "差戻し"].includes(latest.status)) throw new ApiError(409, `第${latest.version}版が${latest.status}です。先に処理してください`);
    const [b] = await tx.insert(s.budgets).values({ orderId, version: (latest?.version ?? 0) + 1, status: "下書き", reason: v.reason, total: latest?.total ?? 0, createdBy: user.id }).returning();
    if (latest) {
      const items = await tx.select().from(s.budgetItems).where(eq(s.budgetItems.budgetId, latest.id));
      if (items.length) await tx.insert(s.budgetItems).values(items.map(({ id: _id, budgetId: _b, ...it }) => ({ ...it, budgetId: b.id })));
    }
    await writeHistory(tx, "budget", b.id, "登録", user.id, { version: b.version, reason: v.reason });
    return b;
  });
});
