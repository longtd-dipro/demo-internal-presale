"use client";
import { useState } from "react";
import { Card, Segmented, Table } from "antd";
import { StatusTag } from "@/components/ui";
import { ymdhm } from "@/lib/format";

type Row = { id: number; system: string; direction: string; kind: string; status: string; count: number; message: string | null; createdAt: Date | string };

export default function IntegrationTable({ rows }: { rows: Row[] }) {
  const systems = ["全て", ...new Set(rows.map((r) => r.system))];
  const [sys, setSys] = useState("全て");
  const list = rows.filter((r) => sys === "全て" || r.system === sys);
  return (
    <Card styles={{ body: { padding: 0 } }}>
      <div className="border-b border-line2 bg-[#FCFDFE] px-4 py-3"><Segmented value={sys} onChange={(v) => setSys(v as string)} options={systems} /></div>
      <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 25, hideOnSinglePage: true }} columns={[
        { title: "日時", dataIndex: "createdAt", width: 150, render: ymdhm }, { title: "システム", dataIndex: "system", width: 180 }, { title: "方向", dataIndex: "direction", width: 70 },
        { title: "処理", dataIndex: "kind", width: 180 }, { title: "件数", dataIndex: "count", align: "right", width: 70 }, { title: "状態", dataIndex: "status", width: 80, render: (v) => <StatusTag s={v} /> },
        { title: "メッセージ", dataIndex: "message", render: (v, r) => <span className={r.status === "エラー" ? "text-err" : "text-sub"}>{v}</span> },
      ]} />
    </Card>
  );
}
