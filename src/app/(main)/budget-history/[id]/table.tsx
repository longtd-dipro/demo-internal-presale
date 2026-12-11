"use client";
import { Table } from "antd";
import { Money } from "@/components/ui";
import { yen } from "@/lib/format";

type R = { key: string; workType: string; costItem: string; description: string | null; before: number | null; after: number | null };
export default function BudgetDiffTable({ rows }: { rows: R[] }) {
  const changed = (r: R) => r.before !== r.after;
  return <Table<R> rowKey="key" size="middle" dataSource={rows} pagination={false} rowClassName={(r) => (changed(r) ? "!font-bold" : "")}
    columns={[
      { title: "工種", dataIndex: "workType" }, { title: "費目", dataIndex: "costItem" }, { title: "内容", dataIndex: "description" },
      { title: "前回", dataIndex: "before", align: "right", render: (v) => (v == null ? "—" : <Money v={v} />) },
      { title: "今回", dataIndex: "after", align: "right", onCell: (r) => ({ className: changed(r) ? "diff" : "" }), render: (v) => (v == null ? "削除" : <Money v={v} />) },
      { title: "差額", key: "d", align: "right", render: (_, r) => { const d = (r.after ?? 0) - (r.before ?? 0); return d ? <span className={d > 0 ? "text-err" : "text-ok"}>{d > 0 ? "+" : ""}{yen(d)}</span> : "—"; } },
    ]}
    summary={(rs) => { const a = rs.reduce((x, r) => x + (r.before ?? 0), 0), b = rs.reduce((x, r) => x + (r.after ?? 0), 0); return <Table.Summary.Row><Table.Summary.Cell index={0} colSpan={3}>合計</Table.Summary.Cell><Table.Summary.Cell index={3} align="right"><Money v={a} /></Table.Summary.Cell><Table.Summary.Cell index={4} align="right"><Money v={b} /></Table.Summary.Cell><Table.Summary.Cell index={5} align="right">{b - a >= 0 ? "+" : ""}{yen(b - a)}</Table.Summary.Cell></Table.Summary.Row>; }} />;
}
