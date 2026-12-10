import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import DealsClient from "./client";

/** SC09 商談管理 */
export default async function DealsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  await requireUser();
  const [rows, opts] = await Promise.all([
    db.select({ d: s.deals, customer: s.vendors.name, staff: s.employees.name }).from(s.deals)
      .leftJoin(s.vendors, eq(s.vendors.id, s.deals.customerId)).leftJoin(s.employees, eq(s.employees.id, s.deals.staffId)).orderBy(desc(s.deals.code)),
    options(),
  ]);
  const sp = await searchParams;
  return <DealsClient openNew={sp.new === "1"} rows={rows.map((r) => ({ ...r.d, customer: r.customer, staff: r.staff }))} opts={opts} />;
}
