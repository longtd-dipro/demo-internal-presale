/**
 * 既存データを業務フロー追加 (請求依頼・入金配賦・検収照合 など) の新しい列に合わせる。
 * `npm run db:push` の後に 1 回実行する (何度実行しても結果は同じ)。
 *   npx tsx scripts/migrate-flows.ts
 */
import "dotenv/config";
import { Client } from "pg";

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query("begin");
    // 入金: 旧方式 (receipts.invoice_id) で消込済のものを 消込済 + 配賦レコードへ
    await c.query(`update receipts set status = '消込済' where invoice_id is not null and status <> '消込済'`);
    await c.query(`insert into receipt_allocations (receipt_id, invoice_id, amount)
      select r.id, r.invoice_id, r.amount from receipts r
      where r.invoice_id is not null and not exists (select 1 from receipt_allocations a where a.receipt_id = r.id)`);
    // 検収: 支払データ作成済・前々月以前のものは請求書照合済とみなす (直近分は照合待ち)
    await c.query(`update inspections set match_status = '照合済', vendor_invoice_amount = amount, matched_at = now()
      where match_status = '未照合' and (payment_id is not null or inspect_month < to_char(current_date - interval '1 month', 'YYYY-MM'))`);
    // 発注: BtoB / WebEDI 送信済は送付方法を記録
    await c.query(`update purchase_orders set sent_method = case when kind = 'アズビル発注' then 'WebEDI' else 'BtoB' end
      where send_status = '送信済' and sent_method is null`);
    // 受注: 完成済の工事は竣工日を工期終了日で補完
    await c.query(`update orders set completed_date = end_date where completion = '完成' and completed_date is null`);
    // 在庫出荷依頼は承認対象になったため、未出庫の依頼中は下書き (申請前) に戻す
    await c.query(`update documents set status = '下書き' where kind = 'stock_request' and status = '依頼中'`);
    await c.query("commit");
    console.log("migrate-flows: done");
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    await c.end();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
