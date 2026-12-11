import { db, schema as s } from "@/db";
import { body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";
import { DocBody, splitDoc } from "@/lib/server/docs";

/** 汎用帳票の新規作成 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, DocBody);
  const { k, row } = splitDoc(v.kind, v.values, v.lines);
  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "documents", k.prefix);
    const [d] = await tx.insert(s.documents).values({ ...row, code, status: k.approval ? "下書き" : k.statuses?.[0] ?? "下書き", createdBy: user.id }).returning();
    await writeHistory(tx, "document", d.id, "登録", user.id, { kind: k.label, code });
    return d;
  });
});
