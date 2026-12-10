import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

/** 申請書の削除 (本人・下書きのみ) */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const e = await db.query.expenses.findFirst({ where: eq(s.expenses.id, id) });
  if (!e) throw notFound("申請書");
  if (e.employeeId !== user.id && user.role !== "admin") throw new ApiError(403, "本人のみ削除できます");
  if (!["下書き", "差戻し"].includes(e.status)) throw new ApiError(409, `${e.status}の申請書は削除できません`);
  await db.delete(s.expenses).where(eq(s.expenses.id, id));
  await writeHistory(db, "expense", id, "削除", user.id);
  return { ok: true };
});

/** 総務: 承認済の経費を支払済にする (振込処理後) */
export const PATCH = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const e = await db.query.expenses.findFirst({ where: eq(s.expenses.id, id) });
  if (!e) throw notFound("申請書");
  if (e.status !== "承認済") throw new ApiError(409, "承認済の申請書のみ支払済にできます");
  await db.update(s.expenses).set({ status: "支払済" }).where(eq(s.expenses.id, id));
  await writeHistory(db, "expense", id, "支払", user.id);
  return { ok: true };
}, { roles: ["ga_mgr", "ga"] });
