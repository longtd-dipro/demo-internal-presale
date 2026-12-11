"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Input, Table } from "antd";
import { Money, PageHeader, StatusTag } from "@/components/ui";
import { pct, yen, ymd } from "@/lib/format";

type Row = { id: number; orderId: number; version: number; status: string; reason: string | null; total: number; createdAt: string | Date; code: string; name: string; contract: number; who: string | null; prev: number | null };

export default function BudgetHistoryClient({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const list = rows.filter((r) => !q || `${r.code}${r.name}${r.reason}`.includes(q));
  return (
    <>
      <PageHeader title="実行予算入力履歴" sc="SC23" desc="全工事の実行予算の版履歴。行をクリックすると前版との比較 (変更箇所は太字・色付き) を表示します。" />
      <Card styles={{ body: { padding: 0 } }}>
        <div className="border-b border-line2 bg-[#FCFDFE] px-4 py-3"><Input.Search placeholder="受注No.・工事名称・変更理由" allowClear className="!w-[320px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} /></div>
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 20, hideOnSinglePage: true }} rowClassName={() => "row-click"}
          onRow={(r) => ({ "data-href": `/budget-history/${r.id}`, onClick: () => router.push(`/budget-history/${r.id}`) }) as React.HTMLAttributes<HTMLElement>}
          columns={[
            { title: "受注No.", dataIndex: "code", width: 120, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> }, { title: "工事名称", dataIndex: "name", ellipsis: true },
            { title: "版", dataIndex: "version", width: 70, render: (v) => `第${v}版` }, { title: "変更日", dataIndex: "createdAt", width: 110, render: (v) => ymd(v) }, { title: "変更者", dataIndex: "who", width: 100 },
            { title: "変更理由", dataIndex: "reason", ellipsis: true }, { title: "変更後予算", dataIndex: "total", align: "right", width: 140, render: (v) => <Money v={v} /> },
            { title: "前版比", key: "d", align: "right", width: 130, render: (_, r) => (r.prev == null ? "—" : <span className={r.total - r.prev > 0 ? "font-bold text-err" : "text-ok"}>{r.total - r.prev >= 0 ? "+" : ""}{yen(r.total - r.prev)}</span>) },
            { title: "原価率", key: "r", align: "right", width: 80, render: (_, r) => pct(r.total / r.contract) }, { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
          ]} />
      </Card>
    </>
  );
}
