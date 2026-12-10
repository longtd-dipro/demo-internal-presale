import { notFound } from "next/navigation";
import Link from "next/link";
import { Card } from "antd";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { historyOf } from "@/lib/server/queries";
import { DL, PageHeader, StatusTag, Money } from "@/components/ui";
import HistoryList from "@/components/domain/HistoryList";
import Comments from "@/components/domain/Comments";

/** SC08 建物台帳 詳細 */
export default async function BuildingDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const id = Number((await params).id);
  const b = await db.query.buildings.findFirst({ where: eq(s.buildings.id, id) });
  if (!b) notFound();
  const [owner, staff, deals, orders, hist] = await Promise.all([
    b.ownerId ? db.query.vendors.findFirst({ where: eq(s.vendors.id, b.ownerId) }) : null,
    b.staffId ? db.query.employees.findFirst({ where: eq(s.employees.id, b.staffId) }) : null,
    db.select().from(s.deals).where(eq(s.deals.buildingId, id)).orderBy(desc(s.deals.code)),
    db.select().from(s.orders).where(eq(s.orders.buildingId, id)).orderBy(desc(s.orders.code)),
    historyOf("buildings", id),
  ]);
  const age = b.builtYear ? new Date().getFullYear() - b.builtYear : 0;
  return (
    <>
      <PageHeader title={b.name} desc={<span className="font-mono">{b.code}</span>} sc="SC08" extra={<Link href="/buildings">一覧へ戻る</Link>} />
      {age >= 10 && <div className="rounded-md border border-[#F2D9A8] bg-warn-bg px-4 py-2.5 text-[14px] text-[#7A5410]">竣工後 {age} 年が経過しています。中央監視・自動制御設備の更新提案を検討してください。</div>}
      <div className="grid gap-4 xl:grid-cols-[7fr_5fr]">
        <Card title="建物情報">
          <DL items={[["所在地", b.address], ["用途", b.use], ["規模", b.floors], ["竣工年", b.builtYear ? `${b.builtYear}年 (築${age}年)` : ""], ["施主", owner?.name], ["CKC窓口", staff?.name],
            ["エリア", b.area], ["メンテ契約", b.maintContract ? "あり" : "なし"], ["次回点検", b.nextMaint], ["主要設備", b.equipment], ["備考", b.note]]} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="商談" styles={{ body: { padding: 0 } }}>
            {deals.length === 0 && <div className="p-6 text-center text-mute">商談はありません</div>}
            {deals.map((d) => <Link key={d.id} href={`/deals/${d.id}`} className="flex items-center gap-2 border-b border-line2 px-4 py-2.5 last:border-0 hover:bg-[#FAFBFD]"><span className="flex-1 text-[14px] text-ink">{d.name}</span><Money v={d.amountNet} /><StatusTag s={d.stage} /></Link>)}
          </Card>
          <Card title="工事履歴" styles={{ body: { padding: 0 } }}>
            {orders.length === 0 && <div className="p-6 text-center text-mute">工事履歴はありません</div>}
            {orders.map((o) => <Link key={o.id} href={`/orders/${o.id}`} className="flex items-center gap-2 border-b border-line2 px-4 py-2.5 last:border-0 hover:bg-[#FAFBFD]"><span className="font-mono text-xs text-sub">{o.code}</span><span className="flex-1 text-[14px] text-ink">{o.name}</span><StatusTag s={o.completion} /></Link>)}
          </Card>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="変更履歴"><HistoryList rows={hist} /></Card>
        <Card title="コメント"><Comments type="building" id={id} /></Card>
      </div>
    </>
  );
}
