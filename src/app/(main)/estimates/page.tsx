import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import EstimatesClient from "./client";

/** SC11 見積台帳 */
export default async function EstimatesPage({ searchParams }: { searchParams: Promise<{ deal?: string; new?: string }> }) {
  await requireUser();
  const { deal, new: isNew } = await searchParams;
  const [rows, opts] = await Promise.all([
    db.select({ e: s.estimates, staff: s.employees.name, dealCode: s.deals.code }).from(s.estimates)
      .leftJoin(s.employees, eq(s.employees.id, s.estimates.staffId)).leftJoin(s.deals, eq(s.deals.id, s.estimates.dealId)).orderBy(desc(s.estimates.code)),
    options(),
  ]);
  const d = deal ? await db.query.deals.findFirst({ where: eq(s.deals.id, Number(deal)) }) : null;
  const cust = d?.customerId ? opts.customers.find((c) => c.value === d.customerId)?.label : undefined;
  return <EstimatesClient rows={rows.map((r) => ({ ...r.e, staff: r.staff, dealCode: r.dealCode }))} opts={opts} newFor={d ? { dealId: d.id, title: d.name, submitTo: cust ?? "" } : isNew === "1" ? {} : undefined} />;
}
