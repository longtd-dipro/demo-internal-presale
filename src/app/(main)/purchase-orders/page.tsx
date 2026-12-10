import { desc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import PoListClient from "./client";

/** SC33 発注照会 / SC35 発注確定 (BtoB 送信) */
export default async function PoPage() {
  await requireUser();
  const [rows, opts] = await Promise.all([
    db.select({ p: s.purchaseOrders, vendor: s.vendors.name, orderCode: s.orders.code, orderName: s.orders.name,
      rate: sql<number>`(select coalesce(max(rate),0) from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')`.mapWith(Number) })
      .from(s.purchaseOrders).leftJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId)).leftJoin(s.orders, eq(s.orders.id, s.purchaseOrders.orderId))
      .orderBy(desc(s.purchaseOrders.code)),
    options(),
  ]);
  return <PoListClient rows={rows.map((r) => ({ ...r.p, vendor: r.vendor, orderCode: r.orderCode, orderName: r.orderName, rate: r.rate }))} opts={opts} />;
}
