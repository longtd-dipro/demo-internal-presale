import { notFound } from "next/navigation";
import Link from "next/link";
import { Card } from "antd";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { LABOR_RATE } from "@/lib/server/queries";
import { Kpi, PageHeader } from "@/components/ui";
import SiteDetailTable from "./table";

/** SC72 現場出面詳細: 工事ごとの作業者別・日別の出面 (自社 + 協力会社) */
export default async function SiteAttendanceDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const o = await db.query.orders.findFirst({ where: eq(s.orders.id, id) });
  if (!o) notFound();
  const [own, partner] = await Promise.all([
    db.select({ date: s.attendances.workDate, name: s.employees.name, hours: s.attendances.hours, overtime: s.attendances.overtime, status: s.attendances.status }).from(s.attendances)
      .innerJoin(s.employees, eq(s.employees.id, s.attendances.employeeId)).where(eq(s.attendances.orderId, id)).orderBy(asc(s.attendances.workDate)),
    db.select({ code: s.documents.code, date: s.documents.docDate, vendor: s.vendors.name, lines: s.documents.lines, status: s.documents.status }).from(s.documents)
      .leftJoin(s.vendors, eq(s.vendors.id, s.documents.vendorId)).where(and(eq(s.documents.kind, "partner_attendance"), eq(s.documents.orderId, id))),
  ]);
  void sql;
  const rows = [
    ...own.map((r, i) => ({ key: `o${i}`, date: r.date, who: r.name, type: "自社", hours: Number(r.hours), overtime: Number(r.overtime), status: r.status })),
    ...partner.flatMap((d) => d.lines.map((l, i) => ({ key: `${d.code}-${i}`, date: d.date ?? "", who: `${l.worker ?? ""} (${d.vendor})`, type: "協力会社", hours: Number(l.hours ?? 0), overtime: Number(l.overtime ?? 0), status: d.status }))),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const ownH = own.reduce((a, r) => a + Number(r.hours) + Number(r.overtime), 0);
  const partH = rows.filter((r) => r.type === "協力会社").reduce((a, r) => a + r.hours + r.overtime, 0);
  return (
    <>
      <PageHeader title={`現場出面詳細 — ${o.name}`} sc="SC72" desc={<span className="font-mono">{o.code}</span>} extra={<Link href="/reports/site_attendance">現場出面一覧へ戻る</Link>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="自社工数" value={ownH} unit="h" sub={`${(ownH / 8).toFixed(1)} 人工`} />
        <Kpi label="協力会社工数" value={partH} unit="h" color="teal" sub={`${(partH / 8).toFixed(1)} 人工`} />
        <Kpi label="作業者数" value={new Set(rows.map((r) => r.who)).size} unit="名" color="warn" />
        <Kpi label="自社労務費" value={`¥${Math.round(own.reduce((a, r) => a + Number(r.hours) + Number(r.overtime) * 1.25, 0) * LABOR_RATE).toLocaleString("ja-JP")}`} color="ok" />
      </div>
      <Card styles={{ body: { padding: 0 } }}><SiteDetailTable rows={rows} /></Card>
    </>
  );
}
