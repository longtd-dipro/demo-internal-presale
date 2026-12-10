import { and, between, eq } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import AttendanceClient from "./client";

/** SC68 出面入力 (現場作業実績) */
export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ week?: string; emp?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const start = dayjs(sp.week ?? undefined).startOf("week").add(1, "day"); // 月曜始まり
  const monday = start.isAfter(dayjs(sp.week ?? undefined)) ? start.subtract(7, "day") : start;
  const days = Array.from({ length: 7 }, (_, i) => monday.add(i, "day").format("YYYY-MM-DD"));
  const canProxy = ["admin", "tech_mgr"].includes(user.role);
  const empId = canProxy && sp.emp ? Number(sp.emp) : user.id;
  const [rows, opts] = await Promise.all([
    db.select().from(s.attendances).where(and(eq(s.attendances.employeeId, empId), between(s.attendances.workDate, days[0], days[6]))),
    options(),
  ]);
  return <AttendanceClient key={`${days[0]}-${empId}`} days={days} empId={empId} canProxy={canProxy} opts={opts}
    rows={rows.map((r) => ({ id: r.id, orderId: r.orderId, workDate: r.workDate, hours: Number(r.hours), overtime: Number(r.overtime), status: r.status }))} />;
}
