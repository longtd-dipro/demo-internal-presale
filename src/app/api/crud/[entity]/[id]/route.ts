import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { diffOf, writeHistory } from "@/lib/server/audit";
import { ENTITIES } from "@/lib/server/crud";

type P = { entity: string; id: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const idCol = (t: unknown) => (t as any).id;

function entityOf(name: string) {
  const e = ENTITIES[name];
  if (!e) throw new ApiError(404, "不明なデータ種別です");
  return e;
}

export const GET = route<P>(async ({ params }) => {
  const e = entityOf(params.entity);
  const [row] = await db.select().from(e.table).where(eq(idCol(e.table), idOf(params.id)));
  if (!row) throw notFound(e.label);
  return row;
});

/** 更新 (部分更新可) — 変更差分を履歴に記録 */
export const PATCH = route<P>(async ({ req, user, params }) => {
  const e = entityOf(params.entity);
  if (e.writeRoles && user.role !== "admin" && !e.writeRoles.includes(user.role)) throw new ApiError(403, `${e.label}の編集権限がありません`);
  const id = idOf(params.id);
  const v = await body(req, e.schema.partial());
  if (params.entity === "vendors" && "status" in v && v.status === "本登録" && !["admin", "ga_mgr"].includes(user.role))
    throw new ApiError(403, "本登録(与信承認)は総務課長のみ可能です");
  return db.transaction(async (tx) => {
    const [before] = (await tx.select().from(e.table).where(eq(idCol(e.table), id))) as Record<string, unknown>[];
    if (!before) throw notFound(e.label);
    const patch: Record<string, unknown> = { ...v };
    if ("updatedAt" in before) patch.updatedAt = new Date();
    // 設計依頼: 受付は担当者の割当が必須、結果返却は対応結果が必須
    if (params.entity === "designs" && "status" in v && v.status !== before.status) {
      const next = { ...before, ...v } as { assigneeId?: number | null; result?: string | null };
      if (v.status === "受付") { if (!next.assigneeId) throw new ApiError(400, "設計担当者を割り当ててください"); patch.acceptedAt = new Date(); }
      if (v.status === "確認待ち" && !next.result?.trim()) throw new ApiError(400, "対応結果を入力してから返却してください");
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [row] = await tx.update(e.table).set(patch as any).where(eq(idCol(e.table), id)).returning();
    await writeHistory(tx, params.entity, id, "更新", user.id, diffOf(before, v as Record<string, unknown>));
    return row;
  });
});

export const DELETE = route<P>(async ({ user, params }) => {
  const e = entityOf(params.entity);
  if (e.deleteRoles && user.role !== "admin" && !e.deleteRoles.includes(user.role)) throw new ApiError(403, `${e.label}の削除権限がありません`);
  const id = idOf(params.id);
  try {
    await db.delete(e.table).where(eq(idCol(e.table), id));
  } catch {
    throw new ApiError(409, "関連データが存在するため削除できません");
  }
  await writeHistory(db, params.entity, id, "削除", user.id);
  return { ok: true };
});
