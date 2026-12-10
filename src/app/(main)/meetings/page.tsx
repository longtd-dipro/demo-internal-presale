import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import MeetingsClient from "./client";

/** SC29 各会議の進捗状況 (品質記録) */
export default async function MeetingsPage() {
  await requireUser();
  const rows = await db.select({ m: s.meetings, code: s.orders.code, name: s.orders.name, completion: s.orders.completion }).from(s.meetings)
    .innerJoin(s.orders, eq(s.orders.id, s.meetings.orderId)).orderBy(asc(s.orders.code), asc(s.meetings.planDate));
  return <MeetingsClient rows={rows.map((r) => ({ ...r.m, code: r.code, name: r.name, completion: r.completion }))} />;
}
