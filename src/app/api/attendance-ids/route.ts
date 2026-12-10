import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, route } from "@/lib/server/api";

/** スマートフォン出面: 保存した出面レコードの ID を取得 (続けて承認申請するため) */
export const GET = route(async ({ req, user }) => {
  const u = new URL(req.url);
  const date = u.searchParams.get("date"), orderId = Number(u.searchParams.get("orderId"));
  if (!date || !orderId) throw new ApiError(400, "date と orderId を指定してください");
  const rows = await db.select({ id: s.attendances.id }).from(s.attendances)
    .where(and(eq(s.attendances.employeeId, user.id), eq(s.attendances.workDate, date), eq(s.attendances.orderId, orderId), eq(s.attendances.status, "下書き")));
  return { ids: rows.map((r) => r.id) };
});
