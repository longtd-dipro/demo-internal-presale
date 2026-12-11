import { notFound } from "next/navigation";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { alarms, approvalList, historyOf, LABOR_RATE, options, orderSummaries } from "@/lib/server/queries";
import OrderDetailClient from "./client";

/** SC14〜SC21 受注詳細 (受注/現場情報・実行予算・発注・請求入金・原価実績・会議) */
export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const { tab } = await searchParams;
  const [sum] = await orderSummaries({ ids: [id] });
  if (!sum) notFound();

  const [budgets, pos, invoices, meetings, building, deal, opts, hist, al] = await Promise.all([
    db.select().from(s.budgets).where(eq(s.budgets.orderId, id)).orderBy(desc(s.budgets.version)),
    db.select({ p: s.purchaseOrders, vendor: s.vendors.name,
      inspected: sql<number>`(select coalesce(sum(amount),0)::bigint from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')`.mapWith(Number),
      rate: sql<number>`(select coalesce(max(rate),0) from inspections i where i.po_id = ${s.purchaseOrders.id} and i.status = '検収済')`.mapWith(Number) })
      .from(s.purchaseOrders).leftJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId)).where(eq(s.purchaseOrders.orderId, id)).orderBy(desc(s.purchaseOrders.issueDate)),
    db.select().from(s.invoices).where(eq(s.invoices.orderId, id)).orderBy(asc(s.invoices.issueDate)),
    db.select().from(s.meetings).where(eq(s.meetings.orderId, id)).orderBy(asc(s.meetings.planDate)),
    sum.buildingId ? db.query.buildings.findFirst({ where: eq(s.buildings.id, sum.buildingId) }) : null,
    sum.dealId ? db.query.deals.findFirst({ where: eq(s.deals.id, sum.dealId) }) : null,
    options(),
    historyOf("order", id),
    alarms([sum]),
  ]);
  const items = budgets.length ? await db.select().from(s.budgetItems).where(inArray(s.budgetItems.budgetId, budgets.map((b) => b.id))).orderBy(asc(s.budgetItems.seq)) : [];
  const poItems = pos.length ? await db.select().from(s.purchaseOrderItems).where(inArray(s.purchaseOrderItems.poId, pos.map((p) => p.p.id))).orderBy(asc(s.purchaseOrderItems.seq)) : [];
  const approvals = (await approvalList({})).filter((a) => a.orderId === id || (a.targetType === "order" && a.targetId === id));

  // 費目別 予算 vs 実績
  const approved = budgets.find((b) => b.status === "承認済");
  const byCost = new Map<string, { budget: number; actual: number }>();
  const add = (k: string, f: "budget" | "actual", v: number) => { const x = byCost.get(k) ?? { budget: 0, actual: 0 }; x[f] += v; byCost.set(k, x); };
  items.filter((i) => i.budgetId === approved?.id).forEach((i) => add(i.costItem, "budget", i.amount));
  pos.forEach((p) => add(p.p.costItem, "actual", p.inspected));
  add("労務費", "actual", sum.costParts.labor);
  add("材料費", "actual", sum.costParts.inventory);
  add("経費", "actual", sum.costParts.expense);
  const forecast = await db.query.documents.findFirst({ where: (d, { and, eq }) => and(eq(d.kind, "cost_forecast"), eq(d.orderId, id)) });
  const poItemsAll = pos.flatMap((p) => poItems.filter((i) => i.poId === p.p.id).map((i) => ({ poCode: p.p.code, kind: p.p.kind, vendor: p.vendor, status: p.p.status, name: i.name, spec: i.spec, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice, amount: i.amount })));
  const hours = await db.execute<{ name: string; h: string; ot: string }>(sql`
    select e.name, sum(a.hours) h, sum(a.overtime) ot from attendances a join employees e on e.id = a.employee_id where a.order_id = ${id} group by e.name order by e.name`);

  return (
    <OrderDetailClient
      user={{ id: user.id, role: user.role }}
      tab={tab ?? "info"}
      order={sum}
      building={building ?? null}
      deal={deal ?? null}
      budgets={budgets.map((b) => ({ ...b, items: items.filter((i) => i.budgetId === b.id).map((i) => ({ ...i, qty: Number(i.qty) })) }))}
      pos={pos.map((p) => ({ ...p.p, vendor: p.vendor, inspected: p.inspected, rate: p.rate, items: poItems.filter((i) => i.poId === p.p.id).map((i) => ({ name: i.name, spec: i.spec, qty: Number(i.qty), unit: i.unit, unitPrice: i.unitPrice })) }))}
      invoices={invoices}
      meetings={meetings}
      approvals={approvals}
      history={hist}
      alarms={al}
      cost={[...byCost.entries()].map(([costItem, v]) => ({ costItem, ...v }))}
      labor={hours.rows.map((r) => ({ name: r.name, hours: Number(r.h), overtime: Number(r.ot), amount: Math.round((Number(r.h) + Number(r.ot) * 1.25) * LABOR_RATE) }))}
      opts={opts}
      forecastPlan={(forecast?.data?.plan as Record<string, number> | undefined) ?? null}
      completionCheck={{
        unbilled: Math.max(0, sum.contractAmount - invoices.filter((i) => i.status !== "差戻し").reduce((a, i) => a + i.amount, 0)),
        uninspected: pos.filter((p) => p.p.status === "承認済").reduce((a, p) => a + Math.max(0, p.p.amount - p.inspected), 0),
      }}
      purchased={poItemsAll}
    />
  );
}
