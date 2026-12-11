import { desc, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import VendorsClient from "./client";

/** SC106 取引先・与信 */
export default async function VendorsPage() {
  const user = await requireUser();
  const rows = await db.select({ v: s.vendors,
    ar: sql<number>`(select coalesce(sum(amount + tax - received),0)::bigint from invoices i where i.customer_id = vendors.id and i.status in ('発行済','一部入金'))`.mapWith(Number),
    ap: sql<number>`(select coalesce(sum(i.amount),0)::bigint from inspections i join purchase_orders p on p.id = i.po_id where p.vendor_id = vendors.id and i.status = '検収済' and i.payment_id is null)`.mapWith(Number),
  }).from(s.vendors).orderBy(desc(s.vendors.kind), s.vendors.code);
  const opts = await options();
  return <VendorsClient banks={opts.banks} rows={rows.map((r) => ({ ...r.v, ar: r.ar, ap: r.ap }))} canDelete={["admin", "ga_mgr"].includes(user.role)} />;
}
