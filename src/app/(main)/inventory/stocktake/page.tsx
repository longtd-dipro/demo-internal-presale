import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import StocktakeClient from "./client";

/** SC82・83 棚卸 (実棚入力 → 差異計算 → 確定・ロック) / 棚卸一覧 */
export default async function StocktakePage() {
  await requireUser();
  const [items, history] = await Promise.all([
    db.select().from(s.inventoryItems).orderBy(s.inventoryItems.code),
    db.select({ d: s.documents, who: s.employees.name }).from(s.documents).leftJoin(s.employees, eq(s.employees.id, s.documents.createdBy)).where(eq(s.documents.kind, "stocktake")).orderBy(desc(s.documents.createdAt)),
  ]);
  return <StocktakeClient items={items} history={history.map((h) => ({ ...h.d, who: h.who }))} />;
}
