import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import type { SessionUser } from "./session";

/** 労務費単価 (賃金ランクマスタの簡略版): 円/時間。残業は 1.25 倍 */
export const LABOR_RATE = 4500;

const n = (v: unknown) => Number(v ?? 0);

/* ───────── 受注 (工事) 集計 ───────── */

export type OrderSummary = Awaited<ReturnType<typeof orderSummaries>>[number];

/** 受注ごとの 実行予算 / 原価実績 / 請求 / 入金 を集計 */
export async function orderSummaries(filter?: { ids?: number[]; open?: boolean }) {
  const where = [];
  if (filter?.ids) where.push(inArray(s.orders.id, filter.ids.length ? filter.ids : [-1]));
  if (filter?.open) where.push(eq(s.orders.completion, "未成"));

  const rows = await db
    .select({
      o: s.orders,
      customer: s.vendors.name,
      sales: sql<string>`(select name from employees where id = ${s.orders.salesId})`,
      manager: sql<string>`(select name from employees where id = ${s.orders.managerId})`,
      dept: s.departments.name,
    })
    .from(s.orders)
    .leftJoin(s.vendors, eq(s.vendors.id, s.orders.customerId))
    .leftJoin(s.departments, eq(s.departments.id, s.orders.departmentId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.orders.code));
  const ids = rows.map((r) => r.o.id);
  if (!ids.length) return [];

  const [bud, pend, ins, lab, inv, exp, bill] = await Promise.all([
    // 最新の承認済み実行予算
    db.execute<{ order_id: number; total: string; version: number }>(sql`
      select distinct on (order_id) order_id, total, version from budgets
      where status = '承認済' and order_id in ${ids} order by order_id, version desc`),
    db.execute<{ order_id: number; c: string }>(sql`select order_id, count(*) c from budgets where status = '承認待ち' and order_id in ${ids} group by order_id`),
    db.execute<{ order_id: number; amt: string; ordered: string }>(sql`
      select p.order_id, coalesce(sum(i.amount) filter (where i.status = '検収済'), 0) amt, 0 ordered
      from purchase_orders p left join inspections i on i.po_id = p.id where p.order_id in ${ids} group by p.order_id`),
    db.execute<{ order_id: number; h: string; ot: string }>(sql`select order_id, sum(hours) h, sum(overtime) ot from attendances where order_id in ${ids} group by order_id`),
    db.execute<{ order_id: number; amt: string }>(sql`
      select m.order_id, sum(m.qty * it.unit_price) amt from inventory_moves m join inventory_items it on it.id = m.item_id
      where m.kind = '出庫' and m.order_id in ${ids} group by m.order_id`),
    db.execute<{ order_id: number; amt: string }>(sql`select order_id, sum(amount) amt from expenses where status in ('承認済','支払済') and order_id in ${ids} group by order_id`),
    db.execute<{ order_id: number; billed: string; received: string }>(sql`
      select order_id, coalesce(sum(amount) filter (where status in ('発行済','一部入金','入金済')), 0) billed, coalesce(sum(received), 0) received from invoices where order_id in ${ids} group by order_id`),
  ]);
  const map = <T extends { order_id: number }>(r: { rows: T[] }) => new Map(r.rows.map((x) => [Number(x.order_id), x]));
  const B = map(bud), PB = map(pend), I = map(ins), L = map(lab), V = map(inv), X = map(exp), BL = map(bill);
  const po = await db.execute<{ order_id: number; amt: string }>(sql`select order_id, sum(amount) amt from purchase_orders where status = '承認済' and order_id in ${ids} group by order_id`);
  const PO = map(po);

  return rows.map(({ o, customer, sales, manager, dept }) => {
    const budget = n(B.get(o.id)?.total);
    const labor = Math.round((n(L.get(o.id)?.h) + n(L.get(o.id)?.ot) * 1.25) * LABOR_RATE);
    const costParts = { inspection: n(I.get(o.id)?.amt), labor, inventory: n(V.get(o.id)?.amt), expense: n(X.get(o.id)?.amt) };
    const cost = costParts.inspection + costParts.labor + costParts.inventory + costParts.expense;
    const total = o.startDate && o.endDate ? dayjs(o.endDate).diff(o.startDate, "day") : 0;
    const elapsed = o.startDate ? dayjs().diff(o.startDate, "day") : 0;
    const plannedProgress = total > 0 ? Math.min(100, Math.max(0, Math.round((elapsed / total) * 100))) : 0;
    return {
      ...o, customer, sales, manager, dept,
      budget, budgetVersion: B.get(o.id)?.version ?? 0, budgetPending: n(PB.get(o.id)?.c) > 0,
      ordered: n(PO.get(o.id)?.amt), cost, costParts,
      billed: n(BL.get(o.id)?.billed), received: n(BL.get(o.id)?.received),
      plannedProgress,
      grossProfit: o.contractAmount - (budget || o.orderBudget),
      costRate: budget ? cost / budget : 0,
    };
  });
}

export type Alarm = { level: "err" | "warn" | "info"; type: string; message: string; orderId?: number; href: string };

/** アラーム (ダッシュボード): 予算超過・工期遅延・未請求・未検収・計上催促・予算未承認 */
export async function alarms(sums?: OrderSummary[]): Promise<Alarm[]> {
  sums ??= await orderSummaries({ open: true });
  const out: Alarm[] = [];
  for (const o of sums.filter((x) => x.completion === "未成")) {
    const href = `/orders/${o.id}`;
    if (o.budget && o.cost / o.budget >= 0.9) out.push({ level: "err", type: "予算超過", message: `${o.name} — 原価実績が実行予算の${((o.cost / o.budget) * 100).toFixed(1)}%に到達`, orderId: o.id, href });
    if (o.plannedProgress - o.progress >= 10) out.push({ level: "err", type: "工期遅延", message: `${o.name} — 進捗${o.progress}% (計画${o.plannedProgress}%)`, orderId: o.id, href });
    const earned = Math.round((o.contractAmount * o.progress) / 100);
    if (earned - o.billed > o.contractAmount * 0.15) out.push({ level: "warn", type: "未請求", message: `${o.name} — 出来高 ¥${(earned - o.billed).toLocaleString("ja-JP")} が未請求`, orderId: o.id, href: `${href}?tab=billing` });
    if (!o.budget) out.push({ level: "warn", type: "予算未承認", message: `${o.name} — 実行予算が未承認です`, orderId: o.id, href: `${href}?tab=budget` });
    if (o.progress >= 95) out.push({ level: "info", type: "計上催促", message: `${o.name} — 竣工間近、売上計上申請が未提出`, orderId: o.id, href });
  }
  const stale = await db.execute<{ id: number; code: string; title: string; order_id: number; name: string }>(sql`
    select p.id, p.code, p.title, p.order_id, o.name from purchase_orders p join orders o on o.id = p.order_id
    where p.status = '承認済' and p.issue_date < now() - interval '30 days'
      and not exists (select 1 from inspections i where i.po_id = p.id and i.status = '検収済')`);
  for (const p of stale.rows) out.push({ level: "warn", type: "未検収", message: `${p.name} — 発注 ${p.code} (${p.title}) が検収未登録 (30日経過)`, orderId: p.order_id, href: `/inspections?po=${p.id}` });
  const order = { err: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/* ───────── 承認 ───────── */

export async function approvalList(opts: { status?: string; applicantId?: number; limit?: number } = {}) {
  const where = [];
  if (opts.status) where.push(eq(s.approvalRequests.status, opts.status));
  if (opts.applicantId) where.push(eq(s.approvalRequests.applicantId, opts.applicantId));
  const reqs = await db
    .select({ r: s.approvalRequests, applicant: s.employees.name, dept: s.departments.name, orderCode: s.orders.code })
    .from(s.approvalRequests)
    .leftJoin(s.employees, eq(s.employees.id, s.approvalRequests.applicantId))
    .leftJoin(s.departments, eq(s.departments.id, s.employees.departmentId))
    .leftJoin(s.orders, eq(s.orders.id, s.approvalRequests.orderId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.approvalRequests.createdAt))
    .limit(opts.limit ?? 200);
  const ids = reqs.map((x) => x.r.id);
  const steps = ids.length
    ? await db.select({ st: s.approvalSteps, actor: s.employees.name }).from(s.approvalSteps).leftJoin(s.employees, eq(s.employees.id, s.approvalSteps.actedBy))
        .where(inArray(s.approvalSteps.requestId, ids)).orderBy(s.approvalSteps.seq)
    : [];
  return reqs.map(({ r, applicant, dept, orderCode }) => {
    const st = steps.filter((x) => x.st.requestId === r.id).map((x) => ({ ...x.st, actor: x.actor }));
    const cur = st.find((x) => x.seq === r.currentStep);
    return { ...r, applicant, dept, orderCode, steps: st, currentLabel: r.status === "承認待ち" ? cur?.label : r.status, currentRoles: cur?.approverRoles ?? "" };
  });
}
export type ApprovalRow = Awaited<ReturnType<typeof approvalList>>[number];

/** 自分宛 (自分の権限で処理できる) 承認待ち */
export async function myApprovals(user: SessionUser) {
  const all = await approvalList({ status: "承認待ち" });
  return all.filter((a) => (user.role === "admin" || a.currentRoles.split(",").includes(user.role)) && a.applicantId !== user.id);
}

export async function approvalsFor(type: string, targetId: number) {
  const all = await approvalList({});
  return all.filter((a) => a.targetType === type && a.targetId === targetId);
}

/* ───────── 共通 ───────── */

export async function historyOf(tableName: string, recordId: number) {
  return db.select({ h: s.histories, user: s.employees.name }).from(s.histories).leftJoin(s.employees, eq(s.employees.id, s.histories.userId))
    .where(and(eq(s.histories.tableName, tableName), eq(s.histories.recordId, recordId))).orderBy(desc(s.histories.createdAt)).limit(50);
}

export async function options() {
  const [emps, vends, orders, buildings, deals, masters] = await Promise.all([
    db.select({ value: s.employees.id, label: s.employees.name, role: s.employees.role }).from(s.employees).where(eq(s.employees.active, true)).orderBy(s.employees.code),
    db.select({ value: s.vendors.id, label: s.vendors.name, kind: s.vendors.kind, status: s.vendors.status, btob: s.vendors.btob }).from(s.vendors).where(ne(s.vendors.status, "取引停止")).orderBy(s.vendors.code),
    db.select({ value: s.orders.id, label: sql<string>`${s.orders.code} || ' ' || ${s.orders.name}`, completion: s.orders.completion, name: s.orders.name, customerId: s.orders.customerId,
      contractAmount: s.orders.contractAmount, startDate: s.orders.startDate, endDate: s.orders.endDate, contractDate: s.orders.contractDate }).from(s.orders).orderBy(desc(s.orders.code)),
    db.select({ value: s.buildings.id, label: s.buildings.name }).from(s.buildings).orderBy(s.buildings.code),
    db.select({ value: s.deals.id, label: sql<string>`${s.deals.code} || ' ' || ${s.deals.name}` }).from(s.deals).orderBy(desc(s.deals.code)),
    db.select().from(s.masterItems).where(eq(s.masterItems.active, true)).orderBy(s.masterItems.sortOrder),
  ]);
  const m = (cat: string) => masters.filter((x) => x.category === cat).map((x) => ({ value: x.name, label: x.name }));
  const items = await db.select({ value: s.inventoryItems.id, label: sql<string>`${s.inventoryItems.code} || ' ' || ${s.inventoryItems.name} || '（在庫 ' || ${s.inventoryItems.qty} || ${s.inventoryItems.unit} || '）'` }).from(s.inventoryItems).orderBy(s.inventoryItems.code);
  return {
    employees: emps, vendors: vends, customers: vends.filter((v) => v.kind === "得意先"), suppliers: vends.filter((v) => v.kind !== "得意先" && v.status === "本登録"),
    orders, openOrders: orders.filter((o) => o.completion === "未成"), buildings, deals,
    departments: (await db.select({ value: s.departments.id, label: s.departments.name }).from(s.departments)),
    units: m("unit"), workTypes: m("worktype"), costItems: m("costitem"), accounts: m("account"), items,
    templates: masters.filter((x) => x.category === "tmpl").map((x) => ({ value: x.id, label: x.name, extra: x.extra })),
    banks: masters.filter((x) => x.category === "bank").map((x) => ({ value: x.code, label: x.name })),
    spotPayees: masters.filter((x) => x.category === "spot_payee").map((x) => ({ value: x.name, label: x.name, extra: x.extra })),
  };
}
export type Options = Awaited<ReturnType<typeof options>>;
