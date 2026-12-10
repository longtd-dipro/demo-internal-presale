import { and, between, desc, eq, sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { myApprovals } from "@/lib/server/queries";
import MobileClient from "./client";
import "./mobile.css";

/** SC154〜157 iPhone 画面 (松プラン): ログイン / メニュー / 出面入力 / 承認 */
export default async function MobilePage({ searchParams }: { searchParams: Promise<{ sc?: string }> }) {
  const user = await requireUser();
  const { sc } = await searchParams;
  const monday = dayjs().day() === 0 ? dayjs().subtract(6, "day") : dayjs().day(1);
  const days = Array.from({ length: 7 }, (_, i) => monday.add(i, "day").format("YYYY-MM-DD"));
  const [orders, workers, att, last, approvals] = await Promise.all([
    db.select({ id: s.orders.id, code: s.orders.code, name: s.orders.name, building: s.buildings.name, startDate: s.orders.startDate, endDate: s.orders.endDate, completion: s.orders.completion, status: s.orders.status })
      .from(s.orders).leftJoin(s.buildings, eq(s.buildings.id, s.orders.buildingId)).orderBy(desc(s.orders.code)),
    db.execute<{ order_id: number; name: string }>(sql`select distinct a.order_id, e.name from attendances a join employees e on e.id = a.employee_id`),
    db.select().from(s.attendances).where(and(eq(s.attendances.employeeId, user.id), between(s.attendances.workDate, days[0], days[6]))),
    db.select({ orderId: s.attendances.orderId }).from(s.attendances).where(eq(s.attendances.employeeId, user.id)).orderBy(desc(s.attendances.workDate)).limit(1),
    myApprovals(user),
  ]);
  return (
    <MobileClient
      sc={Number(sc) || undefined}
      user={{ name: user.name, code: user.code }}
      orders={orders.map((o) => ({ ...o, workers: workers.rows.filter((w) => w.order_id === o.id).map((w) => w.name) }))}
      days={days}
      attendance={att.map((a) => ({ id: a.id, orderId: a.orderId, workDate: a.workDate, hours: Number(a.hours), overtime: Number(a.overtime), status: a.status }))}
      defaultOrderId={last[0]?.orderId ?? orders.find((o) => o.completion === "未成")?.id}
      approvals={approvals.map((a) => ({ id: a.id, targetType: a.targetType, title: a.title, summary: a.summary, applicant: a.applicant ?? "", status: a.status, steps: a.steps.map((x) => ({ seq: x.seq, label: x.label })), currentStep: a.currentStep }))}
    />
  );
}
