import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import InventoryClient from "./client";

/** SC74 在庫管理 (入庫・現場払出・棚卸) */
export default async function InventoryPage() {
  const user = await requireUser();
  const [items, moves, opts] = await Promise.all([
    db.select().from(s.inventoryItems).orderBy(s.inventoryItems.code),
    db.select({ m: s.inventoryMoves, item: s.inventoryItems.name, unit: s.inventoryItems.unit, orderCode: s.orders.code, user: s.employees.name }).from(s.inventoryMoves)
      .innerJoin(s.inventoryItems, eq(s.inventoryItems.id, s.inventoryMoves.itemId)).leftJoin(s.orders, eq(s.orders.id, s.inventoryMoves.orderId))
      .leftJoin(s.employees, eq(s.employees.id, s.inventoryMoves.createdBy)).orderBy(desc(s.inventoryMoves.createdAt)).limit(100),
    options(),
  ]);
  return <InventoryClient canInspect={["admin", "ops", "ga_mgr", "ga", "tech_mgr"].includes(user.role)} items={items} moves={moves.map((r) => ({ ...r.m, item: r.item, unit: r.unit, orderCode: r.orderCode, user: r.user }))} opts={opts} />;
}
