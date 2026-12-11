import { desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { isBillingOps } from "@/lib/server/billing";
import InvoicesClient from "./client";

/** SC99 請求・入金消込 (請求依頼の受付 / 入金の配賦・消込確定) */
export default async function InvoicesPage() {
  const user = await requireAccess("/invoices");
  const [invoices, receipts, emps] = await Promise.all([
    db.select({ i: s.invoices, customer: s.vendors.name, orderCode: s.orders.code, orderName: s.orders.name }).from(s.invoices)
      .leftJoin(s.vendors, eq(s.vendors.id, s.invoices.customerId)).leftJoin(s.orders, eq(s.orders.id, s.invoices.orderId)).orderBy(desc(s.invoices.issueDate)),
    db.select().from(s.receipts).where(ne(s.receipts.status, "消込済")).orderBy(desc(s.receipts.receivedDate)),
    db.select({ id: s.employees.id, name: s.employees.name }).from(s.employees),
  ]);
  const allocs = receipts.length ? await db.select().from(s.receiptAllocations).where(inArray(s.receiptAllocations.receiptId, receipts.map((r) => r.id))) : [];
  const name = (id: number | null) => emps.find((e) => e.id === id)?.name ?? null;
  return (
    <InvoicesClient
      canMatch={isBillingOps(user.role)}
      invoices={invoices.map((r) => ({ ...r.i, customer: r.customer, orderCode: r.orderCode, orderName: r.orderName, requester: name(r.i.requestedBy) }))}
      receipts={receipts.map((r) => ({ ...r, allocations: allocs.filter((a) => a.receiptId === r.id).map((a) => ({ invoiceId: a.invoiceId, amount: a.amount })) }))}
    />
  );
}
