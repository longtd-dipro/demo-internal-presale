import "server-only";
import { sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db } from "@/db";
import { ApiError } from "./api";
import { LABOR_RATE } from "./queries";

type Row = Record<string, unknown>;
const range = (month: string) => [dayjs(month + "-01").format("YYYY-MM-DD"), dayjs(month + "-01").endOf("month").format("YYYY-MM-DD")];
const numify = (rows: Row[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && !/code|Code|date|Date/.test(k) ? Number(v) : v])));
const q = async (x: ReturnType<typeof sql>) => numify((await db.execute<Row>(x)).rows);

/** 出力・帳票の集計 */
export async function runReport(key: string, month: string): Promise<Row[]> {
  const [from, to] = range(month);
  switch (key) {
    case "inspection_checklist":
      return q(sql`select i.id, i.code, to_char(i.inspect_date,'YYYY-MM-DD') "inspectDate", p.code "poCode", p.kind, v.name vendor, o.name "orderName", i.rate, i.amount
        from inspections i join purchase_orders p on p.id = i.po_id join vendors v on v.id = p.vendor_id join orders o on o.id = p.order_id
        where i.status = '検収済' and i.inspect_date between ${from} and ${to} order by i.inspect_date`);
    case "payment_list":
      return q(sql`select p.id, p.batch_code "batchCode", v.name vendor, to_char(p.pay_date,'YYYY-MM-DD') "payDate", p.method, p.amount, p.status from payments p join vendors v on v.id = p.vendor_id
        where p.pay_date <= ${dayjs(to).add(2, "month").format("YYYY-MM-DD")} order by p.pay_date desc`);
    case "payment_notice":
      return q(sql`select v.id, v.name vendor, v.address, to_char(max(p.pay_date),'YYYY-MM-DD') "payDate", count(*) count, sum(p.amount) amount from payments p join vendors v on v.id = p.vendor_id group by v.id, v.name, v.address order by v.name`);
    case "expense_transfer":
      return q(sql`select em.id, em.name employee, count(*) count, sum(e.amount) amount from expenses e join employees em on em.id = e.employee_id
        where e.status in ('承認済','支払済') and e.kind <> '支払依頼' group by em.id, em.name order by em.name`);
    case "payreq_transfer":
      return q(sql`select e.id, e.code, e.kind, em.name employee, e.title, to_char(e.apply_date,'YYYY-MM-DD') "applyDate", e.amount, e.status from expenses e join employees em on em.id = e.employee_id
        where e.kind = '支払依頼' and e.status in ('承認済','支払済') order by e.apply_date desc`);
    case "attendance_checklist":
      return q(sql`select em.id, em.name employee, count(distinct a.work_date) days, sum(a.hours) hours, sum(a.overtime) overtime,
        count(*) filter (where a.status = '下書き') draft, count(*) filter (where a.status = '承認待ち') pending, count(*) filter (where a.status = '承認済') approved
        from attendances a join employees em on em.id = a.employee_id where a.work_date between ${from} and ${to} group by em.id, em.name order by em.name`);
    case "site_attendance":
      return q(sql`select o.id, o.code, o.name, count(distinct a.employee_id) people, coalesce(sum(a.hours + a.overtime),0) hours,
        (select coalesce(sum((l->>'hours')::numeric + coalesce((l->>'overtime')::numeric,0)),0) from documents d, jsonb_array_elements(d.lines) l where d.kind = 'partner_attendance' and d.order_id = o.id and d.doc_date between ${from} and ${to}) partner,
        round(coalesce(sum(a.hours + a.overtime * 1.25),0) * ${LABOR_RATE}) amount
        from orders o left join attendances a on a.order_id = o.id and a.work_date between ${from} and ${to} where o.completion = '未成' group by o.id, o.code, o.name order by o.code`);
    case "stock_checklist":
      return q(sql`select m.id, to_char(m.move_date,'YYYY-MM-DD') "moveDate", m.kind, it.name item, m.qty, o.code "orderCode", m.note, case when m.confirmed then '確認済' else '未確認' end confirmed
        from inventory_moves m join inventory_items it on it.id = m.item_id left join orders o on o.id = m.order_id where m.move_date between ${dayjs(from).subtract(2, "month").format("YYYY-MM-DD")} and ${to} order by m.move_date desc`);
    case "equip_checklist":
      return q(sql`select d.id, d.code, case d.kind when 'equip_request' then '出荷依頼' else '入庫' end "kindLabel", d.title, to_char(d.doc_date,'YYYY-MM-DD') "docDate", o.name "orderName", d.status
        from documents d left join orders o on o.id = d.order_id where d.kind in ('equip_request','equip_receipt') order by d.doc_date desc`);
    case "stock_order_status":
      return q(sql`select id, code, name, location, qty, min_qty "minQty", case when qty = 0 then '在庫切れ・要発注' when qty < min_qty then '発注点割れ・要発注' else '適正' end state from inventory_items order by (qty < min_qty) desc, code`);
    case "cost_transfer":
      return q(sql`select o.id, o.code, o.name, count(*) count, sum(m.qty * it.unit_price) amount from inventory_moves m join inventory_items it on it.id = m.item_id join orders o on o.id = m.order_id
        where m.kind = '出庫' and m.move_date between ${dayjs(from).subtract(2, "month").format("YYYY-MM-DD")} and ${to} group by o.id, o.code, o.name order by o.code`);
    case "ar_list":
      return q(sql`select v.id, v.name customer, count(*) count, sum(i.amount + i.tax) billed, sum(i.received) received, sum(i.amount + i.tax - i.received) balance,
        sum(case when i.due_date < now() then i.amount + i.tax - i.received else 0 end) overdue
        from invoices i join vendors v on v.id = i.customer_id where i.status in ('発行済','一部入金','入金済') group by v.id, v.name order by balance desc`);
    case "ar_ap":
      return q(sql`select '売掛金' type, v.name partner, sum(i.amount + i.tax - i.received) amount from invoices i join vendors v on v.id = i.customer_id where i.status in ('発行済','一部入金') group by v.name
        union all select '買掛金', v.name, sum(i.amount) from inspections i join purchase_orders p on p.id = i.po_id join vendors v on v.id = p.vendor_id where i.status = '検収済' and i.payment_id is null group by v.name order by 1, 3 desc`);
    case "receipt_schedule":
      return q(sql`select i.id, to_char(i.due_date,'YYYY-MM-DD') "dueDate", v.name customer, i.code, i.title, i.amount + i.tax - i.received balance, i.status
        from invoices i join vendors v on v.id = i.customer_id where i.status in ('発行済','一部入金') order by i.due_date`);
    case "invoice_receipt":
      return q(sql`select o.id, o.code, o.name, e.name manager, o.contract_amount contract, coalesce(sum(i.amount) filter (where i.status in ('発行済','一部入金','入金済')),0) billed, coalesce(sum(i.received),0) received
        from orders o left join employees e on e.id = o.manager_id left join invoices i on i.order_id = o.id group by o.id, o.code, o.name, e.name order by o.code`);
    case "sales_list":
      return q(sql`select i.id, to_char(i.issue_date,'YYYY-MM-DD') "issueDate", i.code, v.name customer, i.title, i.amount from invoices i join vendors v on v.id = i.customer_id
        where i.status in ('発行済','一部入金','入金済') and i.issue_date between ${dayjs(from).subtract(11, "month").format("YYYY-MM-DD")} and ${to} order by i.issue_date desc`);
    case "export_history":
      return q(sql`select id, to_char(created_at,'YYYY-MM-DD HH24:MI') "createdAt", system, kind, count, message from integration_logs
        where kind like '%CSV%' or kind like '%出力%' or system in ('FBANK','Biz STATION','データ出力') order by created_at desc limit 200`);
    case "external_export": {
      const tables: [string, string][] = [["orders", "受注"], ["purchase_orders", "発注"], ["inspections", "検収"], ["invoices", "請求"], ["vendors", "取引先"], ["employees", "社員"], ["expenses", "経費"], ["attendances", "出面"]];
      const out: Row[] = [];
      for (const [t, label] of tables) out.push({ id: t, table: t, label, count: Number((await db.execute<{ c: string }>(sql`select count(*) c from ${sql.identifier(t)}`)).rows[0].c) });
      return out;
    }
  }
  throw new ApiError(404, "不明な帳票です");
}

/** 外部データ出力: テーブルの全データ (CSV 用) */
export async function exportTable(table: string) {
  const allow = ["orders", "purchase_orders", "inspections", "invoices", "vendors", "employees", "expenses", "attendances"];
  if (!allow.includes(table)) throw new ApiError(400, "出力できないテーブルです");
  const cols = table === "employees" ? sql`id, code, name, kana, department_id, position, role, email, active` : sql`*`;
  return (await db.execute<Row>(sql`select ${cols} from ${sql.identifier(table)} order by id`)).rows;
}
