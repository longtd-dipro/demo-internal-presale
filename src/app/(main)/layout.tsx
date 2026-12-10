import { sql } from "drizzle-orm";
import { db } from "@/db";
import AppShell from "@/components/AppShell";
import { requireUser } from "@/lib/server/session";
import { myApprovals } from "@/lib/server/queries";

export const dynamic = "force-dynamic";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [pending, att, ins] = await Promise.all([
    myApprovals(user),
    db.execute<{ c: string }>(sql`select count(*) c from attendances where employee_id = ${user.id} and status = '下書き'`),
    // 検収待ち: 承認済の発注のうち検収が 100% 未満のもの
    db.execute<{ c: string }>(sql`select count(*) c from purchase_orders p where p.status = '承認済'
      and coalesce((select max(rate) from inspections i where i.po_id = p.id and i.status = '検収済'), 0) < 100`),
  ]);
  const badges = { approval: pending.length, attendance: Number(att.rows[0].c), inspection: Number(ins.rows[0].c) };
  return <AppShell user={user} badges={badges}>{children}</AppShell>;
}
