import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({
  itemId: z.number().int().positive(), kind: z.enum(["入庫", "出庫", "棚卸"]), qty: z.number().int().min(0),
  orderId: z.number().int().positive().nullish(), moveDate: z.string(), note: z.string().max(200).nullish(),
  inspect: z.boolean().default(false), // 入庫: 検品してから在庫に加算する (入庫予定として登録)
});

/** 在庫の入庫・出庫(現場払出 → 原価振替)・棚卸 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  if (v.kind === "出庫" && !v.orderId) throw new ApiError(400, "出庫先の工事を選択してください");
  if (v.kind !== "棚卸" && v.qty <= 0) throw new ApiError(400, "数量を入力してください");
  return db.transaction(async (tx) => {
    const it = await tx.query.inventoryItems.findFirst({ where: eq(s.inventoryItems.id, v.itemId) });
    if (!it) throw new ApiError(404, "品目が見つかりません");
    const { inspect, ...move } = v;
    if (v.kind === "入庫" && inspect) {
      // 入庫対象確認 → 倉庫へ受入依頼: 検品待ちとして登録 (在庫数はまだ変えない)
      const [m] = await tx.insert(s.inventoryMoves).values({ ...move, status: "検品待ち", createdBy: user.id }).returning();
      await writeHistory(tx, "inventory", it.id, "入庫予定", user.id, { move: m.id, qty: v.qty });
      return { qty: it.qty, status: "検品待ち" };
    }
    let qty = it.qty;
    if (v.kind === "入庫") qty += v.qty;
    if (v.kind === "出庫") { if (v.qty > it.qty) throw new ApiError(400, `在庫数 (${it.qty}${it.unit}) を超えて出庫できません`); qty -= v.qty; }
    if (v.kind === "棚卸") qty = v.qty;
    const moveQty = v.kind === "棚卸" ? v.qty - it.qty : v.qty;
    await tx.insert(s.inventoryMoves).values({ ...move, qty: moveQty, createdBy: user.id });
    await tx.update(s.inventoryItems).set({ qty, updatedAt: new Date() }).where(eq(s.inventoryItems.id, it.id));
    await writeHistory(tx, "inventory", it.id, v.kind, user.id, { qty: { from: it.qty, to: qty } });
    return { qty };
  });
});
