import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { DocBody, splitDoc } from "@/lib/server/docs";

/** 帳票の修正 (承認待ち・承認済・確定済は不可) */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, DocBody);
  const d = await db.query.documents.findFirst({ where: eq(s.documents.id, id) });
  if (!d) throw notFound("帳票");
  if (d.locked || ["承認待ち", "承認済", "完了", "確定"].includes(d.status)) throw new ApiError(409, `${d.status}の帳票は修正できません`);
  const { row } = splitDoc(d.kind, v.values, v.lines);
  const [r] = await db.update(s.documents).set({ ...row, updatedAt: new Date() }).where(eq(s.documents.id, id)).returning();
  await writeHistory(db, "document", id, "更新", user.id, { amount: { from: d.amount, to: row.amount } });
  return r;
});

export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const d = await db.query.documents.findFirst({ where: eq(s.documents.id, id) });
  if (!d) throw notFound("帳票");
  if (d.locked || ["承認待ち", "承認済", "完了"].includes(d.status)) throw new ApiError(409, `${d.status}の帳票は削除できません`);
  await db.delete(s.documents).where(eq(s.documents.id, id));
  await writeHistory(db, "document", id, "削除", user.id, { code: d.code });
  return { ok: true };
});
