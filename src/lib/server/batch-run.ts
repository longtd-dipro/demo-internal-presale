import "server-only";
import { sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError } from "./api";
import { logIntegration, writeHistory } from "./audit";
import { LABOR_RATE } from "./queries";
import type { SessionUser } from "./session";

type Row = Record<string, unknown>;
const range = (month: string) => [dayjs(month + "-01").format("YYYY-MM-DD"), dayjs(month + "-01").endOf("month").format("YYYY-MM-DD")];
const numify = (rows: Row[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && !/code|Code|date|Date|no$/.test(k) ? Number(v) : v])));
const q = async (x: ReturnType<typeof sql>) => numify((await db.execute<Row>(x)).rows);

const expenseSql = (kinds: "expense" | "payreq", statuses: string[], month: string) => {
  const [from, to] = range(month);
  return sql`select e.id, e.code, e.kind, em.name employee, e.title, to_char(e.apply_date,'YYYY-MM-DD') "applyDate", e.amount, e.status
    from expenses e join employees em on em.id = e.employee_id
    where e.status in ${statuses} and e.apply_date <= ${to} and ${kinds === "payreq" ? sql`e.kind = '支払依頼'` : sql`e.kind not in ('支払依頼','仮払申請') and e.advance_id is null`}
      and e.apply_date >= ${dayjs(from).subtract(2, "month").format("YYYY-MM-DD")} order by e.apply_date`;
};
const paySql = (where: ReturnType<typeof sql>) => sql`select p.id, p.batch_code "batchCode", v.name vendor, to_char(p.pay_date,'YYYY-MM-DD') "payDate", p.method, p.amount, p.status
  from payments p join vendors v on v.id = p.vendor_id where ${where} order by p.pay_date`;

/** 抽出 (条件 → 対象データ) */
export async function extractBatch(key: string, month: string): Promise<Row[]> {
  const [from, to] = range(month);
  switch (key) {
    case "expense_data": return q(expenseSql("expense", ["承認済"], month));
    case "expense_journal": case "expense_notice": case "expense_next": return q(expenseSql("expense", ["支払済"], month));
    case "payreq_data": return q(expenseSql("payreq", ["承認済"], month));
    case "payreq_journal": case "payreq_next": return q(expenseSql("payreq", ["支払済"], month));
    case "attendance_journal":
      return q(sql`select o.id, o.code, o.name, sum(a.hours + a.overtime) hours, round(sum(a.hours + a.overtime * 1.25) * ${LABOR_RATE}) amount
        from attendances a join orders o on o.id = a.order_id where a.status = '承認済' and a.work_date between ${from} and ${to} group by o.id, o.code, o.name order by o.code`);
    case "payment_mail": case "payment_auto": return q(paySql(sql`p.status in ('確定','送信済')`));
    case "densai": return q(paySql(sql`p.method = 'でんさい' and p.status = '確定'`));
    case "densai_settle": return q(paySql(sql`p.method = 'でんさい' and p.status = '送信済' and p.pay_date <= now()`));
    case "completion":
      return q(sql`select id, code, name, to_char(end_date,'YYYY-MM-DD') "endDate", progress, contract_amount "contractAmount" from orders
        where completion = '未成' and status = '承認済' and (progress >= 100 or (end_date < now() and progress >= 95)) order by code`);
    case "closing": {
      const r = (await db.execute<{ sales: string; cost: string; ar: string }>(sql`select
        (select coalesce(sum(amount),0) from invoices where status in ('発行済','一部入金','入金済') and issue_date between ${dayjs(month + "-01").startOf("year").format("YYYY-MM-DD")} and ${to}) sales,
        (select coalesce(sum(amount),0) from inspections where status = '検収済' and inspect_date <= ${to}) cost,
        (select coalesce(sum(amount + tax - received),0) from invoices where status in ('発行済','一部入金')) ar`)).rows[0];
      return [{ item: "当期売上 (請求発行・税抜)", value: Number(r.sales) }, { item: "外注・材料原価 (検収)", value: Number(r.cost) }, { item: "売掛金残高", value: Number(r.ar) }];
    }
    case "azbil_data":
      return q(sql`select p.id, p.code, o.name "orderName", p.title, p.amount, p.send_status "sendStatus" from purchase_orders p join orders o on o.id = p.order_id
        where p.kind = 'アズビル発注' and p.status = '承認済' and p.send_status in ('未送信','エラー') order by p.code`);
  }
  throw new ApiError(404, "不明な処理です");
}

/** 実行 (業務データの更新 + 外部連携ログ) */
export async function executeBatch(key: string, month: string, user: SessionUser) {
  const rows = await extractBatch(key, month);
  if (!rows.length && key !== "closing") throw new ApiError(409, "処理対象のデータがありません");
  const ids = rows.map((r) => Number(r.id)).filter(Boolean);
  const total = rows.reduce((a, r) => a + Number(r.amount ?? 0), 0);
  return db.transaction(async (tx) => {
    const log = (system: string, kind: string, message: string) => logIntegration(tx, { system, direction: "送信", kind, status: "正常", count: rows.length, message });
    switch (key) {
      case "expense_data":
        await tx.execute(sql`update expenses set status = '支払済' where id in ${ids}`);
        await log("Galileopt", "経費精算 仕訳データ", `${month} ${total.toLocaleString("ja-JP")}円`);
        await log("FBANK", "経費精算 振込データ", `${rows.length}件`);
        break;
      case "payreq_data":
        await tx.execute(sql`update expenses set status = '支払済' where id in ${ids}`);
        await log("FBANK", "支払依頼 支払予定データ", `${total.toLocaleString("ja-JP")}円`);
        break;
      case "expense_journal": case "payreq_journal": await log("Galileopt", "自動仕訳", `${month} ${total.toLocaleString("ja-JP")}円`); break;
      case "expense_notice": await log("メール", "支払通知書 (PDF) 送信", `${rows.length}名`); break;
      case "expense_next": case "payreq_next": await log("基幹システム", "次回更新 (データ確定)", month); break;
      case "attendance_journal": {
        // 締め: 対象月の承認済出面を確定 (以降は修正不可)
        const [from, to] = range(month);
        await tx.execute(sql`update attendances set closed = true where status = '承認済' and work_date between ${from} and ${to}`);
        await log("Galileopt", "出面 労務費仕訳", `${month} ${total.toLocaleString("ja-JP")}円 (出面 締め済)`);
        break;
      }
      case "payment_mail": await log("メール", "支払明細書メール送信", `${new Set(rows.map((r) => r.vendor)).size}社`); break;
      case "payment_auto": await log("Galileopt", "支払仕訳 自動振替", `${total.toLocaleString("ja-JP")}円`); break;
      case "densai":
        await tx.execute(sql`update payments set status = '送信済' where id in ${ids}`);
        await log("Biz STATION", "でんさい 支払データ (CSV)", `${total.toLocaleString("ja-JP")}円`);
        break;
      case "densai_settle": await log("Galileopt", "でんさい 決済仕訳", `${total.toLocaleString("ja-JP")}円`); break;
      case "completion":
        await tx.execute(sql`update orders set completion = '完成', progress = 100, completed_date = coalesce(completed_date, current_date), updated_at = now() where id in ${ids}`);
        for (const id of ids) await writeHistory(tx, "order", id, "完成確定", user.id);
        await log("Galileopt", "完成工事高 振替", `${rows.length}件`);
        break;
      case "closing":
        await tx.insert(s.bulletins).values({ title: `【決算確定】${dayjs(month + "-01").format("YYYY年M月")} 締めの決算を確定しました`, postedBy: "総務部", authorId: user.id, important: true });
        await log("Galileopt", "決算確定", month);
        break;
      case "azbil_data":
        await tx.execute(sql`update purchase_orders set send_status = '送信済', sent_method = 'WebEDI', sent_at = current_date where id in ${ids}`);
        await logIntegration(tx, { system: "アズビル WebEDI", direction: "送信", kind: "アズビル発注データ", status: "正常", count: rows.length, message: `${total.toLocaleString("ja-JP")}円` });
        break;
    }
    return { count: rows.length, total };
  });
}
