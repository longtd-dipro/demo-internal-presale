import { desc, eq, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import InvoicesClient from "./client";

/** SC99 請求・入金消込 */
export default async function InvoicesPage() {
  const user = await requireAccess("/invoices");
  const [invoices, receipts] = await Promise.all([
    db.select({ i: s.invoices, customer: s.vendors.name, orderCode: s.orders.code, orderId: s.orders.id }).from(s.invoices)
      .leftJoin(s.vendors, eq(s.vendors.id, s.invoices.customerId)).leftJoin(s.orders, eq(s.orders.id, s.invoices.orderId)).orderBy(desc(s.invoices.issueDate)),
    db.select().from(s.receipts).where(isNull(s.receipts.invoiceId)).orderBy(desc(s.receipts.receivedDate)),
  ]);
  return <InvoicesClient canMatch={["admin", "ops", "ga_mgr", "ga"].includes(user.role)} invoices={invoices.map((r) => ({ ...r.i, customer: r.customer, orderCode: r.orderCode }))} receipts={receipts} />;
}
