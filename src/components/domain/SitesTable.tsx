"use client";
import { Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useRouter } from "next/navigation";
import { Money, Progress, StatusTag } from "@/components/ui";
import { pct, ymd } from "@/lib/format";

export type SiteRow = {
  id: number; code: string; name: string; customer: string | null; manager: string | null; sales: string | null; contractAmount: number; budget: number;
  cost: number; billed: number; received: number; progress: number; plannedProgress: number; endDate: string | null; completion: string; status: string; alerts?: string[];
};

export default function SitesTable({ rows, compact, pageSize = 20 }: { rows: SiteRow[]; compact?: boolean; pageSize?: number }) {
  const router = useRouter();
  const cols: ColumnsType<SiteRow> = [
    { title: "受注No.", dataIndex: "code", width: 120, sorter: (a, b) => a.code.localeCompare(b.code), render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
    { title: "工事名称", dataIndex: "name", ellipsis: true, width: compact ? 240 : undefined, render: (v, r) => <div><div className="font-medium">{v}</div>{!compact && <div className="text-xs text-mute">{r.customer}</div>}</div> },
    ...(compact ? [] : [{ title: "工事担当", dataIndex: "manager", width: 100 }]),
    { title: "受注金額", dataIndex: "contractAmount", align: "right", width: 130, sorter: (a, b) => a.contractAmount - b.contractAmount, render: (v) => <Money v={v} /> },
    { title: "実行予算", dataIndex: "budget", align: "right", width: 130, render: (v) => (v ? <Money v={v} /> : <Tag color="warning" variant="filled">未承認</Tag>) },
    {
      title: "原価消化率", key: "rate", width: 150, sorter: (a, b) => a.cost / (a.budget || 1) - b.cost / (b.budget || 1),
      render: (_, r) => { const x = r.budget ? (r.cost / r.budget) * 100 : 0; return <Progress value={x} tone={x >= 90 ? "err" : x >= 80 ? "warn" : undefined} />; },
    },
    { title: "進捗", dataIndex: "progress", width: 140, sorter: (a, b) => a.progress - b.progress, render: (v, r) => <Progress value={v} tone={r.plannedProgress - v >= 10 ? "err" : undefined} /> },
    ...(compact ? [] : [
      { title: "請求済", dataIndex: "billed", align: "right" as const, width: 120, render: (v: number, r: SiteRow) => <div><Money v={v} /><div className="text-xs text-mute">{pct(v / (r.contractAmount || 1), 0)}</div></div> },
      { title: "工期(終了)", dataIndex: "endDate", width: 110, render: (v: string) => ymd(v) },
    ]),
    { title: "状態", key: "st", width: 130, render: (_, r) => <div className="flex flex-wrap gap-1">{r.alerts?.length ? r.alerts.map((a) => <Tag key={a} color={["予算超過", "工期遅延"].includes(a) ? "error" : "warning"} variant="filled">{a}</Tag>) : <StatusTag s={r.completion} />}</div> },
  ];
  return (
    <Table<SiteRow> rowKey="id" size="middle" columns={cols} dataSource={rows} pagination={rows.length > pageSize ? { pageSize } : false} scroll={{ x: compact ? 900 : 1300 }}
      rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/orders/${r.id}`, onClick: () => router.push(`/orders/${r.id}`) }) as React.HTMLAttributes<HTMLElement>} />
  );
}
