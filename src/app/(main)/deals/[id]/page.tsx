import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { historyOf, options } from "@/lib/server/queries";
import DealDetailClient from "./client";

/** SC10 商談詳細 (見積・設計依頼・受注への連携) */
export default async function DealDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const d = await db.query.deals.findFirst({ where: eq(s.deals.id, id) });
  if (!d) notFound();
  const [ests, designs, orders, hist, opts] = await Promise.all([
    db.select().from(s.estimates).where(eq(s.estimates.dealId, id)).orderBy(desc(s.estimates.code)),
    db.select({ r: s.designRequests, assignee: s.employees.name }).from(s.designRequests).leftJoin(s.employees, eq(s.employees.id, s.designRequests.assigneeId)).where(eq(s.designRequests.dealId, id)),
    db.select().from(s.orders).where(eq(s.orders.dealId, id)),
    historyOf("deals", id),
    options(),
  ]);
  return <DealDetailClient deal={d} estimates={ests} designs={designs.map((x) => ({ ...x.r, assignee: x.assignee }))} orders={orders} history={hist} opts={opts} />;
}
