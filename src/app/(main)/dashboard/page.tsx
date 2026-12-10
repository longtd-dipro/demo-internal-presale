import Link from "next/link";
import { Card } from "antd";
import { desc } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { alarms, approvalList, myApprovals, orderSummaries } from "@/lib/server/queries";
import { Kpi, PageHeader } from "@/components/ui";
import SitesTable from "@/components/domain/SitesTable";
import AlarmList from "@/components/domain/AlarmList";
import ApprovalMiniList from "@/components/domain/ApprovalMiniList";
import ScopeSwitch from "./ScopeSwitch";
import { oku, ymd } from "@/lib/format";

/** SC02/SC03 ダッシュボード (営業部・技術部) */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const user = await requireUser();
  const { scope } = await searchParams;
  const isMgr = ["admin", "sales_mgr", "tech_mgr", "exec"].includes(user.role);
  const all = scope === "all" || (isMgr && scope !== "mine");
  const sums = await orderSummaries({ open: true });
  const mine = all ? sums : sums.filter((o) => o.salesId === user.id || o.managerId === user.id);
  const [al, pending, myReq, board] = await Promise.all([
    alarms(sums),
    myApprovals(user),
    approvalList({ applicantId: user.id, limit: 6 }),
    db.select().from(s.bulletins).orderBy(desc(s.bulletins.important), desc(s.bulletins.createdAt)).limit(5),
  ]);
  const myAlarms = al.filter((a) => !a.orderId || mine.some((o) => o.id === a.orderId));
  const total = mine.reduce((a, o) => a + o.contractAmount, 0);
  const rows = mine.map((o) => ({ ...o, alerts: [...new Set(myAlarms.filter((a) => a.orderId === o.id).map((a) => a.type))] }));
  const title = user.role.startsWith("tech") ? "技術部 ダッシュボード" : "営業部 ダッシュボード";

  return (
    <>
      <PageHeader title={title} sc="SC02" desc="ログインユーザーに紐づく未成工事・アラーム・申請状況" extra={<ScopeSwitch all={all} />} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="進行中の現場" value={mine.length} unit="件" sub={`受注総額 ${oku(total)}億円`} href="/orders" />
        <Kpi label="承認依頼 (自分宛)" value={pending.length} unit="件" color="warn" sub={pending.length ? `最古: ${ymd(pending[pending.length - 1].createdAt)}` : "なし"} href="/approvals" />
        <Kpi label="申請中 (自分の申請)" value={myReq.filter((r) => r.status === "承認待ち").length} unit="件" color="teal" sub={`差戻し ${myReq.filter((r) => r.status === "差戻し").length}件`} href="/approvals?tab=mine" />
        <Kpi label="アラーム" value={myAlarms.length} unit="件" color="err" sub={`重大 ${myAlarms.filter((a) => a.level === "err").length}件`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[8fr_4fr]">
        <Card title="進行現場情報" extra={<Link href="/orders">すべて表示 →</Link>} styles={{ body: { padding: 0 } }}>
          <SitesTable rows={rows} compact />
        </Card>
        <Card title="アラーム" styles={{ body: { padding: 0 } }}><AlarmList items={myAlarms} /></Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="承認依頼一覧" extra={<Link href="/approvals">承認画面へ →</Link>} styles={{ body: { padding: 0 } }}><ApprovalMiniList rows={pending.slice(0, 6)} /></Card>
        <Card title="申請中一覧 (自分の申請)" styles={{ body: { padding: 0 } }}><ApprovalMiniList rows={myReq} mine /></Card>
        <Card title="掲示板" styles={{ body: { padding: 0 } }}>
          {board.map((b) => (
            <div key={b.id} className="border-b border-line2 px-4 py-2.5 last:border-0">
              <b className={`text-[14px] font-medium ${b.important ? "text-err" : ""}`}>{b.title}</b>
              <div className="mt-0.5 text-xs text-mute">{ymd(b.createdAt)} · {b.postedBy}</div>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
