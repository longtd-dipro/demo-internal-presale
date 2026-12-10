import Link from "next/link";
import { Card } from "antd";
import { desc, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { alarms, myApprovals } from "@/lib/server/queries";
import { Kpi, PageHeader, StatusTag } from "@/components/ui";
import AlarmList from "@/components/domain/AlarmList";
import ApprovalMiniList from "@/components/domain/ApprovalMiniList";
import BoardPost from "./board";
import { ymd, ymdhm, yen } from "@/lib/format";

/** SC04/SC05 ダッシュボード (総務部・業務課) */
export default async function AdminDashboard() {
  const user = await requireAccess("/dashboard/admin");
  const q = async (x: ReturnType<typeof sql>) => Number(((await db.execute<{ v: string }>(x)).rows[0]?.v) ?? 0);
  const [pending, al, unordered, sendNg, unmatched, unpaid, expWait, logs, board] = await Promise.all([
    myApprovals(user), alarms(),
    q(sql`select count(*) v from deals d where d.stage = '受注' and not exists (select 1 from orders o where o.deal_id = d.id)`),
    q(sql`select count(*) v from purchase_orders where status = '承認済' and send_status in ('未送信','エラー')`),
    q(sql`select count(*) v from receipts where invoice_id is null`),
    q(sql`select coalesce(sum(amount),0) v from inspections where status = '検収済' and payment_id is null`),
    q(sql`select count(*) v from expenses where status = '承認済'`),
    db.execute<{ system: string; kind: string; status: string; created_at: string; message: string | null }>(sql`select distinct on (system) system, kind, status, created_at, message from integration_logs order by system, created_at desc`),
    db.select().from(s.bulletins).orderBy(desc(s.bulletins.important), desc(s.bulletins.createdAt)).limit(6),
  ]);
  const ng = logs.rows.filter((l) => l.status === "エラー");
  return (
    <>
      <PageHeader title="総務・業務 ダッシュボード" sc="SC04" desc="受注処理・発注送信・入金消込・支払・経費・外部連携の処理状況" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-6">
        <Kpi label="承認依頼 (自分宛)" value={pending.length} unit="件" color="warn" href="/approvals" />
        <Kpi label="受注処理されていない案件" value={unordered} unit="件" color="err" href="/deals" />
        <Kpi label="BtoB 未送信/エラー" value={sendNg} unit="件" color="warn" href="/purchase-orders" />
        <Kpi label="未消込の入金" value={unmatched} unit="件" color="teal" href="/invoices" />
        <Kpi label="未払検収 (税抜)" value={yen(unpaid)} href="/payments" />
        <Kpi label="経費 支払待ち" value={expWait} unit="件" color="ok" href="/expenses" />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="処理依頼 (承認)" extra={<Link href="/approvals">承認画面 →</Link>} styles={{ body: { padding: 0 } }}><ApprovalMiniList rows={pending.slice(0, 6)} /></Card>
        <Card title="アラーム (請求・検収)" styles={{ body: { padding: 0 } }}><AlarmList items={al.filter((a) => ["未請求", "未検収", "計上催促"].includes(a.type))} max={6} /></Card>
        <Card title="連携処理状況" extra={ng.length > 0 ? <span className="text-xs font-bold text-err">エラー {ng.length}件</span> : <Link href="/integrations">ログ →</Link>} styles={{ body: { padding: 0 } }}>
          {logs.rows.map((l) => (
            <div key={l.system} className="flex items-center gap-2 border-b border-line2 px-4 py-2 last:border-0">
              <div className="min-w-0 flex-1"><div className="text-[14px]">{l.system}</div><div className="truncate text-xs text-mute">{l.kind} · {ymdhm(l.created_at)}{l.message && l.status === "エラー" ? ` · ${l.message}` : ""}</div></div>
              <StatusTag s={l.status} />
            </div>
          ))}
        </Card>
      </div>
      <Card title="掲示板" extra={<BoardPost />} styles={{ body: { padding: 0 } }}>
        {board.map((b) => (
          <div key={b.id} className="border-b border-line2 px-4 py-2.5 last:border-0">
            <b className={`text-[14px] font-medium ${b.important ? "text-err" : ""}`}>{b.title}</b>
            {b.body && <div className="text-sm text-sub">{b.body}</div>}
            <div className="mt-0.5 text-xs text-mute">{ymd(b.createdAt)} · {b.postedBy}</div>
          </div>
        ))}
      </Card>
    </>
  );
}
