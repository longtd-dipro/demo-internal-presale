import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { logIntegration, nextCode, writeHistory } from "@/lib/server/audit";

const Body = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), counts: z.array(z.object({ itemId: z.number().int().positive(), qty: z.number().int().min(0) })).min(1) });

/** 棚卸の確定: 実棚数との差異を在庫に反映 (棚卸移動) し、棚卸データをロック */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const dup = await tx.query.documents.findFirst({ where: (d, { and, eq }) => and(eq(d.kind, "stocktake"), eq(d.title, `${v.month} 棚卸`)) });
    if (dup) throw new ApiError(409, `${v.month} の棚卸は既に確定 (ロック) されています`);
    const items = await tx.select().from(s.inventoryItems).where(inArray(s.inventoryItems.id, v.counts.map((c) => c.itemId)));
    const lines = [];
    let diffAmount = 0;
    for (const c of v.counts) {
      const it = items.find((x) => x.id === c.itemId);
      if (!it) continue;
      const diff = c.qty - it.qty;
      lines.push({ itemId: it.id, code: it.code, name: it.name, book: it.qty, actual: c.qty, diff, amount: diff * it.unitPrice });
      diffAmount += diff * it.unitPrice;
      if (diff !== 0) {
        await tx.insert(s.inventoryMoves).values({ itemId: it.id, kind: "棚卸", qty: diff, moveDate: dayjs(v.month + "-01").endOf("month").format("YYYY-MM-DD"), note: `${v.month} 棚卸差異`, createdBy: user.id, confirmed: true });
        await tx.update(s.inventoryItems).set({ qty: c.qty, updatedAt: new Date() }).where(eq(s.inventoryItems.id, it.id));
      }
    }
    const code = await nextCode(tx, "documents", "ST");
    await tx.insert(s.documents).values({ kind: "stocktake", code, title: `${v.month} 棚卸`, status: "確定", locked: true, docDate: dayjs().format("YYYY-MM-DD"), amount: diffAmount, lines, createdBy: user.id });
    await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "棚卸差異 仕訳", status: "正常", count: lines.filter((l) => l.diff).length, message: `${diffAmount.toLocaleString("ja-JP")}円` });
    await writeHistory(tx, "stocktake", 0, "確定", user.id, { month: v.month, diffAmount });
    return { code, diffAmount };
  });
}, { roles: ["ga_mgr", "ga", "ops", "tech_mgr"] });
