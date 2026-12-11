import { notFound } from "next/navigation";
import Link from "next/link";
import { Card } from "antd";
import { and, asc, desc, eq, lt } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { Kpi, PageHeader, StatusTag } from "@/components/ui";
import BudgetDiffTable from "./table";
import { yen, ymd } from "@/lib/format";

/** SC24 実行予算入力履歴 詳細 — 前版との比較 (見積額・受注時原価と共に表示) */
export default async function BudgetHistoryDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const b = await db.query.budgets.findFirst({ where: eq(s.budgets.id, id) });
  if (!b) notFound();
  const o = (await db.query.orders.findFirst({ where: eq(s.orders.id, b.orderId) }))!;
  const prev = await db.query.budgets.findFirst({ where: and(eq(s.budgets.orderId, b.orderId), lt(s.budgets.version, b.version)), orderBy: desc(s.budgets.version) });
  const [items, prevItems] = await Promise.all([
    db.select().from(s.budgetItems).where(eq(s.budgetItems.budgetId, id)).orderBy(asc(s.budgetItems.seq)),
    prev ? db.select().from(s.budgetItems).where(eq(s.budgetItems.budgetId, prev.id)).orderBy(asc(s.budgetItems.seq)) : Promise.resolve([]),
  ]);
  const est = o.dealId ? await db.query.estimates.findFirst({ where: and(eq(s.estimates.dealId, o.dealId), eq(s.estimates.isValid, true)) }) : null;
  const keyOf = (i: { workType: string; costItem: string }) => `${i.workType}|${i.costItem}`;
  const keys = [...new Set([...prevItems.map(keyOf), ...items.map(keyOf)])];
  const rows = keys.map((k) => {
    const a = prevItems.find((x) => keyOf(x) === k), c = items.find((x) => keyOf(x) === k);
    return { key: k, workType: (c ?? a)!.workType, costItem: (c ?? a)!.costItem, description: (c ?? a)!.description, before: a?.amount ?? null, after: c?.amount ?? null };
  });
  return (
    <>
      <PageHeader title={<>実行予算 第{b.version}版 <StatusTag s={b.status} /></>} sc="SC24" desc={<>{o.code} {o.name} · 変更日 {ymd(b.createdAt)} · 理由: {b.reason}</>}
        extra={<><Link href="/budget-history">一覧へ戻る</Link><Link href={`/orders/${o.id}?tab=budget`}>受注詳細を開く →</Link></>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="見積額 (仕切)" value={est ? yen(est.amountNet) : "—"} />
        <Kpi label="受注時原価 (営業)" value={yen(o.orderBudget)} color="teal" />
        <Kpi label={prev ? `前版 (第${prev.version}版)` : "前版"} value={prev ? yen(prev.total) : "—"} color="warn" />
        <Kpi label={`今回 (第${b.version}版)`} value={yen(b.total)} color="pri" />
        <Kpi label="差額 (今回 − 前回)" value={prev ? `${b.total - prev.total >= 0 ? "+" : ""}${yen(b.total - prev.total)}` : "—"} color={prev && b.total > prev.total ? "err" : "ok"} />
      </div>
      <Card title="工種・費目別 比較 (変更箇所は太字・色付き)" styles={{ body: { padding: 0 } }}><BudgetDiffTable rows={rows} /></Card>
    </>
  );
}
