import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

/** 検収の取消 (支払データ作成前のみ) */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const row = await db.query.inspections.findFirst({ where: eq(s.inspections.id, id) });
  if (!row) throw notFound("検収");
  if (row.paymentId) throw new ApiError(409, "支払データ作成済みのため取消できません");
  await db.update(s.inspections).set({ status: "取消済" }).where(eq(s.inspections.id, id));
  await writeHistory(db, "inspection", id, "取消", user.id);
  return { ok: true };
}, { roles: ["ops", "ga_mgr", "tech_mgr"] });
