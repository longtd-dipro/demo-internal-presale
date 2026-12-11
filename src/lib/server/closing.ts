import "server-only";
import { sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db, type Tx } from "@/db";

type Exec = typeof db | Tx;

export type ClosingInvoice = { id: number; code: string; title: string; customer: string | null; orderId: number; orderCode: string; issueDate: string; amount: number; status: string; closingId: number | null };
export type ClosingWarning = { kind: "未発行の請求" | "竣工済・未請求" | "竣工済・未検収"; orderId: number; orderCode: string; orderName: string; detail: string; amount: number };

export const monthRange = (month: string) => [dayjs(month + "-01").format("YYYY-MM-DD"), dayjs(month + "-01").endOf("month").format("YYYY-MM-DD")] as const;

/** 対象月に請求日がある請求 (発行済以降は売上計上の対象) */
export async function closingInvoices(x: Exec, month: string) {
  const [from, to] = monthRange(month);
  const r = await x.execute<ClosingInvoice>(sql`
    select i.id, i.code, i.title, v.name customer, o.id "orderId", o.code "orderCode", to_char(i.issue_date,'YYYY-MM-DD') "issueDate", i.amount, i.status, i.closing_id "closingId"
    from invoices i join orders o on o.id = i.order_id left join vendors v on v.id = i.customer_id
    where i.issue_date between ${from} and ${to} and i.status <> '差戻し' order by i.issue_date, i.code`);
  return r.rows.map((x) => ({ ...x, amount: Number(x.amount) }));
}

/**
 * 月締め前の確認事項
 *  - 対象月の請求で、まだ発行されていないもの (依頼中・未発行)
 *  - 対象月までに竣工した工事で、請求残 (受注金額 - 請求累計) があるもの
 *  - 対象月までに竣工した工事で、承認済発注の未検収残があるもの
 */
export async function closingWarnings(x: Exec, month: string): Promise<ClosingWarning[]> {
  const [from, to] = monthRange(month);
  const pending = await x.execute<{ order_id: number; code: string; name: string; inv: string; status: string; amount: string }>(sql`
    select o.id order_id, o.code, o.name, i.code inv, i.status, i.amount from invoices i join orders o on o.id = i.order_id
    where i.issue_date between ${from} and ${to} and i.status in ('依頼中','未発行')`);
  const unbilled = await x.execute<{ id: number; code: string; name: string; remain: string }>(sql`
    select o.id, o.code, o.name, o.contract_amount - coalesce((select sum(amount) from invoices where order_id = o.id and status in ('発行済','一部入金','入金済')),0) remain
    from orders o where o.completion = '完成' and o.completed_date <= ${to}`);
  const uninspected = await x.execute<{ id: number; code: string; name: string; remain: string }>(sql`
    select o.id, o.code, o.name, sum(p.amount - coalesce((select sum(amount) from inspections where po_id = p.id and status = '検収済'),0)) remain
    from orders o join purchase_orders p on p.order_id = o.id and p.status = '承認済'
    where o.completion = '完成' and o.completed_date <= ${to} group by o.id, o.code, o.name`);
  return [
    ...pending.rows.map((r) => ({ kind: "未発行の請求" as const, orderId: Number(r.order_id), orderCode: r.code, orderName: r.name, detail: `${r.inv} (${r.status})`, amount: Number(r.amount) })),
    ...unbilled.rows.filter((r) => Number(r.remain) > 0).map((r) => ({ kind: "竣工済・未請求" as const, orderId: Number(r.id), orderCode: r.code, orderName: r.name, detail: "受注金額に対する請求残", amount: Number(r.remain) })),
    ...uninspected.rows.filter((r) => Number(r.remain) > 0).map((r) => ({ kind: "竣工済・未検収" as const, orderId: Number(r.id), orderCode: r.code, orderName: r.name, detail: "承認済発注の検収残", amount: Number(r.remain) })),
  ];
}
