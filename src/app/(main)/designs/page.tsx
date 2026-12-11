import { desc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import DesignsClient from "./client";

/** SC84・85 設計依頼書 一覧・詳細 */
export default async function DesignsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [rows, opts] = await Promise.all([
    db.select({ r: s.designRequests, deal: s.deals.name, dealCode: s.deals.code,
      requester: sql<string>`(select name from employees where id = ${s.designRequests.requesterId})`, assignee: sql<string>`(select name from employees where id = ${s.designRequests.assigneeId})` })
      .from(s.designRequests).leftJoin(s.deals, eq(s.deals.id, s.designRequests.dealId)).orderBy(desc(s.designRequests.requestDate)),
    options(),
  ]);
  return <DesignsClient userId={user.id} openId={sp.id ? Number(sp.id) : undefined} opts={opts} rows={rows.map((x) => ({ ...x.r, deal: x.deal, dealCode: x.dealCode, requester: x.requester, assignee: x.assignee }))} />;
}
