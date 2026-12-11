import { desc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import BudgetHistoryClient from "./client";

/** SC23 実行予算入力履歴 一覧 */
export default async function BudgetHistoryPage() {
  await requireUser();
  const rows = await db.select({ b: s.budgets, code: s.orders.code, name: s.orders.name, contract: s.orders.contractAmount, who: s.employees.name,
    prev: sql<number>`(select total from budgets p where p.order_id = ${s.budgets.orderId} and p.version < ${s.budgets.version} order by p.version desc limit 1)`.mapWith(Number) })
    .from(s.budgets).innerJoin(s.orders, eq(s.orders.id, s.budgets.orderId)).leftJoin(s.employees, eq(s.employees.id, s.budgets.createdBy)).orderBy(desc(s.budgets.createdAt));
  return <BudgetHistoryClient rows={rows.map((r) => ({ ...r.b, code: r.code, name: r.name, contract: r.contract, who: r.who, prev: r.prev || null }))} />;
}
