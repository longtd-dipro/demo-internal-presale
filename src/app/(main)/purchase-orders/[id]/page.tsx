import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { approvalsFor, historyOf, options } from "@/lib/server/queries";
import PoDetailClient from "./client";

/** SC16〜18 発注伝票 詳細 */
export default async function PoDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const po = await db.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, id) });
  if (!po) notFound();
  const [items, vendor, order, ins, apr, hist, opts] = await Promise.all([
    db.select().from(s.purchaseOrderItems).where(eq(s.purchaseOrderItems.poId, id)).orderBy(asc(s.purchaseOrderItems.seq)),
    db.query.vendors.findFirst({ where: eq(s.vendors.id, po.vendorId) }),
    db.query.orders.findFirst({ where: eq(s.orders.id, po.orderId) }),
    db.select().from(s.inspections).where(eq(s.inspections.poId, id)).orderBy(desc(s.inspections.inspectDate)),
    approvalsFor("po", id),
    historyOf("po", id),
    options(),
  ]);
  return <PoDetailClient po={po} items={items.map((i) => ({ name: i.name, spec: i.spec, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice }))} vendor={vendor!} order={order!} inspections={ins} approvals={apr} history={hist} opts={opts} canProcess={["admin", "ops", "ga_mgr", "ga", "tech_mgr"].includes(user.role)} />;
}
