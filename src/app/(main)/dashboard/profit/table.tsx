"use client";
import { useRouter } from "next/navigation";
import { Table } from "antd";
import { Money, Progress } from "@/components/ui";
import { pct } from "@/lib/format";
import type { OrderSummary } from "@/lib/server/queries";

export default function ProfitTable({ rows }: { rows: OrderSummary[] }) {
  const router = useRouter();
  return (
    <Table<OrderSummary> rowKey="id" size="small" dataSource={rows} pagination={false} scroll={{ x: 760 }} rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/orders/${r.id}?tab=cost`, onClick: () => router.push(`/orders/${r.id}?tab=cost`) }) as React.HTMLAttributes<HTMLElement>}
      columns={[
        { title: "工事", dataIndex: "name", ellipsis: true },
        { title: "受注金額", dataIndex: "contractAmount", align: "right", width: 130, render: (v) => <Money v={v} />, sorter: (a, b) => a.contractAmount - b.contractAmount },
        { title: "予定粗利率", key: "g", align: "right", width: 100, sorter: (a, b) => a.grossProfit / a.contractAmount - b.grossProfit / b.contractAmount, render: (_, r) => <span className={r.grossProfit / r.contractAmount < 0.2 ? "font-bold text-err" : ""}>{pct(r.grossProfit / r.contractAmount)}</span> },
        { title: "予算消化", key: "c", width: 150, sorter: (a, b) => a.costRate - b.costRate, render: (_, r) => <Progress value={r.costRate * 100} tone={r.costRate >= 0.9 ? "err" : undefined} /> },
        { title: "進捗", dataIndex: "progress", width: 130, render: (v) => <Progress value={v} /> },
      ]} />
  );
}
