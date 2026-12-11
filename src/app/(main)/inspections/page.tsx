import { desc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import InspectionsClient from "./client";

/** SC38 検収入力 (出来高査定) */
export default async function InspectionsPage({ searchParams }: { searchParams: Promise<{ po?: string }> }) {
  const user = await requireUser();
  const { po } = await searchParams;
  const [pos, hist] = await Promise.all([
    db.select({ p: s.purchaseOrders, vendor: s.vendors.name, btob: s.vendors.btob, orderCode: s.orders.code, orderName: s.orders.name,
      rate: sql<number>`(select coalesce(max(rate),0) from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')`.mapWith(Number),
      inspected: sql<number>`(select coalesce(sum(amount),0)::bigint from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')`.mapWith(Number),
      last: sql<string | null>`(select max(inspect_date)::text from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')` })
      .from(s.purchaseOrders).leftJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId)).leftJoin(s.orders, eq(s.orders.id, s.purchaseOrders.orderId))
      .where(eq(s.purchaseOrders.status, "承認済")).orderBy(desc(s.purchaseOrders.issueDate)),
    db.select({ i: s.inspections, poCode: s.purchaseOrders.code, title: s.purchaseOrders.title, vendor: s.vendors.name, orderName: s.orders.name })
      .from(s.inspections).innerJoin(s.purchaseOrders, eq(s.purchaseOrders.id, s.inspections.poId)).leftJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId))
      .leftJoin(s.orders, eq(s.orders.id, s.purchaseOrders.orderId)).orderBy(desc(s.inspections.createdAt)).limit(300),
  ]);
  const items = await db.select().from(s.purchaseOrderItems);
  return <InspectionsClient poItems={items.map((i) => ({ poId: i.poId, name: i.name, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice }))} canCancel={["admin", "ops", "ga_mgr", "tech_mgr"].includes(user.role)} canMatch={["admin", "ops", "ga_mgr", "ga"].includes(user.role)} focus={po ? Number(po) : undefined}
    pos={pos.map((r) => ({ ...r.p, vendor: r.vendor, btob: r.btob, orderCode: r.orderCode, orderName: r.orderName, rate: r.rate, inspected: r.inspected, last: r.last }))}
    history={hist.map((r) => ({ ...r.i, poCode: r.poCode, title: r.title, vendor: r.vendor, orderName: r.orderName }))} />;
}
