import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { diffOf, writeHistory } from "@/lib/server/audit";
import { EstimateBody, exclusiveValid, saveItems } from "@/lib/server/estimate";

/** 見積修正: 承認済の見積は 有効/無効 の切替のみ可能 */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, EstimateBody.partial());
  return db.transaction(async (tx) => {
    const e = await tx.query.estimates.findFirst({ where: eq(s.estimates.id, id) });
    if (!e) throw notFound("見積");
    const onlyValid = Object.keys(v).every((k) => k === "isValid");
    if (!onlyValid && !["下書き", "差戻し"].includes(e.status)) throw new ApiError(409, `${e.status}の見積は修正できません (新しい見積を作成してください)`);
    const { items, ...head } = v;
    const amounts = items ? await saveItems(tx, id, items) : {};
    const [row] = await tx.update(s.estimates).set({ ...head, ...amounts, updatedAt: new Date() }).where(eq(s.estimates.id, id)).returning();
    if (v.isValid) {
      await exclusiveValid(tx, id, row.dealId);
      if (row.dealId && row.status === "承認済") await tx.update(s.deals).set({ amountList: row.amountList, amountNet: row.amountNet, amountCost: row.amountCost, updatedAt: new Date() }).where(eq(s.deals.id, row.dealId));
    }
    await writeHistory(tx, "estimate", id, "更新", user.id, diffOf(e, { ...head, ...amounts }));
    return row;
  });
});
