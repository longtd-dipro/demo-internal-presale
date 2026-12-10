"use client";
import Link from "next/link";
import { Card, Table, Tooltip } from "antd";
import dayjs from "dayjs";
import { Note, PageHeader } from "@/components/ui";
import { ymd } from "@/lib/format";

type Row = { id: number; orderId: number; kind: string; planDate: string | null; heldDate: string | null; status: string; code: string; name: string; completion: string };
const KINDS = ["着工会議", "技術検討・予算会議", "進捗会議", "完了・報告会議"];

export default function MeetingsClient({ rows }: { rows: Row[] }) {
  const orders = [...new Map(rows.map((r) => [r.orderId, r])).values()];
  const cell = (o: number, k: string) => {
    const m = rows.find((r) => r.orderId === o && r.kind === k);
    if (!m) return <span className="text-mute">—</span>;
    const late = m.status !== "完了" && m.planDate && dayjs(m.planDate).isBefore(dayjs());
    return (
      <Tooltip title={m.status === "完了" ? `実施 ${ymd(m.heldDate)}` : `予定 ${ymd(m.planDate)}`}>
        <span className={`inline-flex h-7 min-w-[86px] items-center justify-center rounded-md px-2 text-xs font-medium ${m.status === "完了" ? "bg-ok-bg text-ok" : late ? "bg-err-bg text-err" : "bg-[#F0F2F5] text-sub"}`}>
          {m.status === "完了" ? `✓ ${dayjs(m.heldDate).format("M/D")}` : late ? `遅延 ${dayjs(m.planDate).format("M/D")}` : `予定 ${dayjs(m.planDate).format("M/D")}`}
        </span>
      </Tooltip>
    );
  };
  const late = rows.filter((m) => m.status !== "完了" && m.planDate && dayjs(m.planDate).isBefore(dayjs()));
  return (
    <>
      <PageHeader title="各会議の進捗状況" sc="SC29" desc="案件別の会議スケジュールと議事録 (品質記録)。セルをクリックすると工事の会議記録タブを開きます。" />
      {late.length > 0 && <Note tone="warn">予定日を過ぎて未実施の会議が {late.length} 件あります。</Note>}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<Row> rowKey="orderId" size="middle" dataSource={orders} pagination={false} scroll={{ x: 900 }} columns={[
          { title: "工事", key: "o", render: (_, r) => <Link href={`/orders/${r.orderId}?tab=meetings`}><div className="font-medium text-ink">{r.name}</div><div className="font-mono text-xs text-mute">{r.code}</div></Link> },
          ...KINDS.map((k) => ({ title: k, key: k, width: 150, align: "center" as const, render: (_: unknown, r: Row) => <Link href={`/orders/${r.orderId}?tab=meetings`}>{cell(r.orderId, k)}</Link> })),
        ]} />
      </Card>
    </>
  );
}
