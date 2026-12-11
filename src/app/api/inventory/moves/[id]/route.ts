import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({
  result: z.enum(["良品", "要確認"]),
  qty: z.number().int().min(1), // 検品で確認した良品数量
  note: z.string().trim().max(200).nullish(),
});

/** 検品 (倉庫): 良品 → 入庫確定 (在庫加算) / 要確認 → 保留 (仕入先へ確認) */
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const m = await tx.query.inventoryMoves.findFirst({ where: eq(s.inventoryMoves.id, id) });
    if (!m) throw notFound("入庫");
    if (m.kind !== "入庫" || !["検品待ち", "要確認"].includes(m.status)) throw new ApiError(409, "検品待ちの入庫のみ検品できます");
    if (v.qty > m.qty) throw new ApiError(400, `入庫予定数 (${m.qty}) を超えています`);
    const note = [m.note, v.note].filter(Boolean).join(" / ") || null;
    if (v.result === "要確認") {
      await tx.update(s.inventoryMoves).set({ status: "要確認", inspectResult: "要確認", note }).where(eq(s.inventoryMoves.id, id));
      await writeHistory(tx, "inventory", m.itemId, "検品 (要確認)", user.id, { move: id, note: v.note });
      return { status: "要確認" };
    }
    const it = await tx.query.inventoryItems.findFirst({ where: eq(s.inventoryItems.id, m.itemId) });
    if (!it) throw notFound("品目");
    await tx.update(s.inventoryMoves).set({ status: "確定", inspectResult: "良品", qty: v.qty, note }).where(eq(s.inventoryMoves.id, id));
    await tx.update(s.inventoryItems).set({ qty: it.qty + v.qty, updatedAt: new Date() }).where(eq(s.inventoryItems.id, it.id));
    await writeHistory(tx, "inventory", it.id, "入庫確定", user.id, { move: id, qty: { from: it.qty, to: it.qty + v.qty } });
    return { status: "確定", qty: it.qty + v.qty };
  });
}, { roles: ["admin", "ops", "ga_mgr", "ga", "tech_mgr"] });
