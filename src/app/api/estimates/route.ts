import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { EstimateBody as Body, exclusiveValid, saveItems } from "@/lib/server/estimate";
import { body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

/** 見積作成 (SC12): 見積番号は KD-YYMM-NNNN で自動採番 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "estimates", "KD");
    const { items, ...head } = v;
    const [e] = await tx.insert(s.estimates).values({ ...head, code, staffId: user.id, status: "下書き" }).returning();
    const amounts = await saveItems(tx, e.id, items);
    const [row] = await tx.update(s.estimates).set(amounts).where(eq(s.estimates.id, e.id)).returning();
    if (v.isValid) await exclusiveValid(tx, e.id, v.dealId);
    await writeHistory(tx, "estimate", e.id, "登録", user.id, { code, ...amounts });
    return row;
  });
});

