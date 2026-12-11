import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { approvalsFor, historyOf, options } from "@/lib/server/queries";
import VendorDetailClient from "./client";

/** SC107 取引先詳細 (基本・支払・請求・変更履歴) */
export default async function VendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const v = await db.query.vendors.findFirst({ where: eq(s.vendors.id, id) });
  if (!v) notFound();
  const [pos, invs, hist, apr, opts] = await Promise.all([
    db.select({ p: s.purchaseOrders, orderName: s.orders.name }).from(s.purchaseOrders).leftJoin(s.orders, eq(s.orders.id, s.purchaseOrders.orderId)).where(eq(s.purchaseOrders.vendorId, id)).orderBy(desc(s.purchaseOrders.issueDate)).limit(50),
    db.select().from(s.invoices).where(eq(s.invoices.customerId, id)).orderBy(desc(s.invoices.issueDate)).limit(50),
    historyOf("vendors", id),
    approvalsFor("vendor", id),
    options(),
  ]);
  return <VendorDetailClient vendor={v} canApprove={["admin", "ga_mgr"].includes(user.role)} pos={pos.map((r) => ({ ...r.p, orderName: r.orderName }))} invoices={invs} history={hist} approvals={apr} banks={opts.banks} userId={user.id} />;
}
