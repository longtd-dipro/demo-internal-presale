import { desc, eq } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { isBillingOps } from "@/lib/server/billing";
import { closingInvoices, closingWarnings } from "@/lib/server/closing";
import ClosingClient from "./client";

/** 売上月締: 竣工確認 → 月締対象確認・実行 → 連携結果確認 */
export default async function ClosingPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireAccess("/closing");
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : dayjs().subtract(1, "month").format("YYYY-MM");
  const [closings, invoices, warnings, completed] = await Promise.all([
    db.select({ c: s.salesClosings, closer: s.employees.name }).from(s.salesClosings).leftJoin(s.employees, eq(s.employees.id, s.salesClosings.closedBy)).orderBy(desc(s.salesClosings.month)),
    closingInvoices(db, month),
    closingWarnings(db, month),
    db.select({ id: s.orders.id, code: s.orders.code, name: s.orders.name, completedDate: s.orders.completedDate, contractAmount: s.orders.contractAmount }).from(s.orders)
      .where(eq(s.orders.completion, "完成")).orderBy(desc(s.orders.completedDate)).limit(30),
  ]);
  const checkers = await db.select({ id: s.employees.id, name: s.employees.name }).from(s.employees);
  const nameOf = (id: number | null) => checkers.find((e) => e.id === id)?.name ?? null;
  return (
    <ClosingClient
      month={month}
      canClose={isBillingOps(user.role)}
      canCancel={["admin", "ga_mgr"].includes(user.role)}
      closings={closings.map((r) => ({ ...r.c, closer: r.closer, checker: nameOf(r.c.linkCheckedBy), closedAt: r.c.closedAt.toISOString(), linkCheckedAt: r.c.linkCheckedAt?.toISOString() ?? null }))}
      invoices={invoices}
      warnings={warnings}
      completed={completed.filter((o) => o.completedDate?.startsWith(month))}
    />
  );
}
