import { desc } from "drizzle-orm";
import { db } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";
import { ENTITIES } from "@/lib/server/crud";

function entityOf(name: string) {
  const e = ENTITIES[name];
  if (!e) throw new ApiError(404, "不明なデータ種別です");
  return e;
}

/** 一覧 */
export const GET = route<{ entity: string }>(async ({ params }) => {
  const e = entityOf(params.entity);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return db.select().from(e.table).orderBy(desc((e.table as any).id)).limit(1000);
});

/** 新規登録 */
export const POST = route<{ entity: string }>(async ({ req, user, params }) => {
  const e = entityOf(params.entity);
  const v = await body(req, e.schema);
  // スポット支払先は申請者が登録できる (経費・支払依頼)
  const spot = params.entity === "masters" && (v as { category?: string }).category === "spot_payee";
  if (!spot && e.writeRoles && user.role !== "admin" && !e.writeRoles.includes(user.role)) throw new ApiError(403, `${e.label}の登録権限がありません`);
  return db.transaction(async (tx) => {
    const values: Record<string, unknown> = { ...v };
    // 取引先の新規登録は必ず仮登録から (本登録は与信審査の承認で)
    if (params.entity === "vendors" && !["admin", "ga_mgr"].includes(user.role)) values.status = "仮登録";
    if (e.codePrefix) values.code = await nextCode(tx, e.codePrefix.table, e.codePrefix.prefix);
    if (params.entity === "bulletins") values.authorId = user.id;
    if (params.entity === "designs") values.requesterId = user.id;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [row] = (await tx.insert(e.table).values(values as any).returning()) as { id: number }[];
    await writeHistory(tx, params.entity, row.id, "登録", user.id, values);
    return row;
  });
});
