"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Segmented, Table } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { Money, PageHeader, StatusTag } from "@/components/ui";
import EstimateEditor, { type EstInit } from "@/components/domain/EstimateEditor";
import { pct, ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Row = { id: number; code: string; title: string; dealCode: string | null; issueDate: string; isValid: boolean; amountList: number; amountNet: number; amountCost: number; submitTo: string | null; staff: string | null; status: string };

export default function EstimatesClient({ rows, opts, newFor }: { rows: Row[]; opts: Options; newFor?: EstInit }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [v, setV] = useState("有効");
  const [init, setInit] = useState<EstInit | null>(newFor ?? null);
  const list = rows.filter((r) => (v === "全て" || (v === "有効") === r.isValid) && (!q || `${r.code}${r.title}${r.submitTo}${r.dealCode}`.includes(q)));
  return (
    <>
      <PageHeader title="見積台帳" sc="SC11" desc="見積番号は自動採番。承認された有効見積の金額は商談金額へ自動反映されます。" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setInit({})}>見積作成</Button>} />
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Input.Search placeholder="見積番号・現場名・提出先" allowClear className="!w-[300px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
          <Segmented value={v} onChange={(x) => setV(x as string)} options={["有効", "無効", "全て"]} />
          <span className="ml-auto text-sm text-mute">{list.length} 件</span>
        </div>
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 20, hideOnSinglePage: true }} rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/estimates/${r.id}`, onClick: () => router.push(`/estimates/${r.id}`) }) as React.HTMLAttributes<HTMLElement>}
          scroll={{ x: 1100 }} columns={[
            { title: "見積番号", dataIndex: "code", width: 130, render: (x) => <span className="font-mono text-sm text-sub">{x}</span> },
            { title: "現場名", dataIndex: "title", ellipsis: true, render: (x, r) => <div><div className="font-medium">{x}</div><div className="text-xs text-mute">{r.dealCode}</div></div> },
            { title: "見積作成日", dataIndex: "issueDate", width: 110, render: ymd }, { title: "提出先", dataIndex: "submitTo", width: 160 },
            { title: "定価", dataIndex: "amountList", align: "right", width: 140, render: (x) => <Money v={x} /> }, { title: "仕切", dataIndex: "amountNet", align: "right", width: 140, render: (x) => <Money v={x} /> },
            { title: "仕切率", key: "r", align: "right", width: 80, render: (_, r) => (r.amountList ? pct(r.amountNet / r.amountList) : "—") },
            { title: "作成者", dataIndex: "staff", width: 100 }, { title: "有効", dataIndex: "isValid", width: 70, render: (x) => <StatusTag s={x ? "有効" : "無効"} /> }, { title: "状態", dataIndex: "status", width: 90, render: (x) => <StatusTag s={x} /> },
          ]} />
      </Card>
      <EstimateEditor open={!!init} init={init ?? {}} opts={opts} onClose={() => setInit(null)} onSaved={(id) => router.push(`/estimates/${id}`)} />
    </>
  );
}
