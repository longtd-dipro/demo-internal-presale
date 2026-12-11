import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { approvalList, options } from "@/lib/server/queries";
import ExpensesClient from "./client";

/** SC49〜58 経費・申請書 (旅費交通費・交際費・経費精算・仮払申請・支払依頼) */
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ id?: string; new?: string }> }) {
  const user = await requireUser();
  const { id, new: isNew } = await searchParams;
  const ga = ["admin", "ga_mgr", "ga", "exec"].includes(user.role);
  const rows = await db.select({ e: s.expenses, employee: s.employees.name, orderCode: s.orders.code }).from(s.expenses)
    .leftJoin(s.employees, eq(s.employees.id, s.expenses.employeeId)).leftJoin(s.orders, eq(s.orders.id, s.expenses.orderId))
    .where(ga ? undefined : or(eq(s.expenses.employeeId, user.id), id ? eq(s.expenses.id, Number(id)) : undefined)).orderBy(desc(s.expenses.applyDate));
  const ids = rows.map((r) => r.e.id);
  const [items, opts, apr] = await Promise.all([
    ids.length ? db.select().from(s.expenseItems).where(inArray(s.expenseItems.expenseId, ids)) : [],
    options(),
    approvalList({}),
  ]);
  const advances = await db.select({ id: s.expenses.id, code: s.expenses.code, title: s.expenses.title, amount: s.expenses.amount, employeeId: s.expenses.employeeId, status: s.expenses.status, settledAt: s.expenses.settledAt }).from(s.expenses)
    .where(and(eq(s.expenses.kind, "仮払申請"), inArray(s.expenses.status, ["承認済", "支払済"])));
  return <ExpensesClient advances={advances} openNew={isNew === "1"} userId={user.id} ga={ga} openId={id ? Number(id) : undefined} opts={opts}
    rows={rows.map((r) => ({ ...r.e, employee: r.employee, orderCode: r.orderCode, items: items.filter((i) => i.expenseId === r.e.id), approval: apr.find((a) => a.targetType === "expense" && a.targetId === r.e.id) ?? null }))} />;
}
