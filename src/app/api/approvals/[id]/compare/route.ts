import { and, asc, desc, eq, lt } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { idOf, notFound, route } from "@/lib/server/api";

type Line = { label: string; before: number | null; after: number | null; note?: string };

/** 承認依頼の詳細: 変更前後の比較表 (実行予算は前版との差、その他は明細) */
export const GET = route<{ id: string }>(async ({ params }) => {
  const r = await db.query.approvalRequests.findFirst({ where: eq(s.approvalRequests.id, idOf(params.id)) });
  if (!r) throw notFound("申請");
  const lines: Line[] = [];
  let title = "明細";
  if (r.targetType === "budget") {
    title = "実行予算 前版との比較";
    const b = await db.query.budgets.findFirst({ where: eq(s.budgets.id, r.targetId) });
    if (b) {
      const prev = await db.query.budgets.findFirst({ where: and(eq(s.budgets.orderId, b.orderId), lt(s.budgets.version, b.version), eq(s.budgets.status, "承認済")), orderBy: desc(s.budgets.version) });
      const cur = await db.select().from(s.budgetItems).where(eq(s.budgetItems.budgetId, b.id)).orderBy(asc(s.budgetItems.seq));
      const old = prev ? await db.select().from(s.budgetItems).where(eq(s.budgetItems.budgetId, prev.id)) : [];
      const k = (x: { workType: string; costItem: string }) => `${x.workType} / ${x.costItem}`;
      for (const key of [...new Set([...old.map(k), ...cur.map(k)])]) lines.push({ label: key, before: old.find((x) => k(x) === key)?.amount ?? null, after: cur.find((x) => k(x) === key)?.amount ?? null });
    }
  } else if (r.targetType === "po") {
    title = "発注明細";
    for (const i of await db.select().from(s.purchaseOrderItems).where(eq(s.purchaseOrderItems.poId, r.targetId))) lines.push({ label: `${i.name} × ${Number(i.qty)}${i.unit ?? ""}`, before: null, after: i.amount });
  } else if (r.targetType === "estimate") {
    title = "見積明細 (仕切)";
    for (const i of await db.select().from(s.estimateItems).where(eq(s.estimateItems.estimateId, r.targetId))) lines.push({ label: i.name, before: i.listPrice * Number(i.qty), after: i.netPrice * Number(i.qty), note: "定価 → 仕切" });
  } else if (r.targetType === "expense") {
    title = "経費明細";
    for (const i of await db.select().from(s.expenseItems).where(eq(s.expenseItems.expenseId, r.targetId))) lines.push({ label: `${i.useDate} ${i.account} ${i.description}`, before: null, after: i.amount });
  } else if (r.targetType === "document") {
    const d = await db.query.documents.findFirst({ where: eq(s.documents.id, r.targetId) });
    title = "帳票明細";
    for (const l of d?.lines ?? []) lines.push({ label: Object.values(l).filter((v) => typeof v === "string").join(" / "), before: null, after: Number(l.amount ?? (Number(l.qty ?? 0) * Number(l.unitPrice ?? 0))) || null });
  }
  return { title, lines };
});
