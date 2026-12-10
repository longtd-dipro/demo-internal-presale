import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { approvalsFor, historyOf, options } from "@/lib/server/queries";
import EstimateDetailClient from "./client";

/** SC12 見積詳細 */
export default async function EstimateDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const e = await db.query.estimates.findFirst({ where: eq(s.estimates.id, id) });
  if (!e) notFound();
  const [items, deal, apr, hist, opts] = await Promise.all([
    db.select().from(s.estimateItems).where(eq(s.estimateItems.estimateId, id)).orderBy(asc(s.estimateItems.seq)),
    e.dealId ? db.query.deals.findFirst({ where: eq(s.deals.id, e.dealId) }) : null,
    approvalsFor("estimate", id), historyOf("estimate", id), options(),
  ]);
  return <EstimateDetailClient est={e} deal={deal ?? null} approvals={apr} history={hist} opts={opts}
    items={items.map((i) => ({ name: i.name, spec: i.spec, qty: Number(i.qty), unit: i.unit, listPrice: i.listPrice, netPrice: i.netPrice, costPrice: i.costPrice }))} />;
}
