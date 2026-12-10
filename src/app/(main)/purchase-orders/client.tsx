"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Popconfirm, Segmented, Select, Table } from "antd";
import { CloudUploadOutlined, DownloadOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Money, PageHeader, Progress, StatusTag } from "@/components/ui";
import PoEditor, { type PoInit } from "@/components/domain/PoEditor";
import { useApi } from "@/components/useApi";
import { downloadCsv } from "@/lib/csv";
import { ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Row = { id: number; code: string; kind: string; title: string; vendor: string | null; orderCode: string | null; orderName: string | null; issueDate: string; amount: number; status: string; sendStatus: string; rate: number };

export default function PoListClient({ rows, opts }: { rows: Row[]; opts: Options }) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("全て");
  const [st, setSt] = useState<string | undefined>();
  const [sel, setSel] = useState<number[]>([]);
  const [init, setInit] = useState<PoInit | null>(null);
  const list = rows.filter((r) => (kind === "全て" || r.kind === kind) && (!st || r.status === st || r.sendStatus === st) && (!q || `${r.code}${r.title}${r.vendor}${r.orderCode}${r.orderName}`.includes(q)));
  const sendable = rows.filter((r) => sel.includes(r.id) && r.status === "承認済" && ["未送信", "エラー"].includes(r.sendStatus));

  return (
    <>
      <PageHeader title="発注照会" sc="SC33" desc="工事発注・機器発注・アズビル発注の照会。承認済の発注を BtoBプラットフォーム / WebEDI へ送信します。"
        extra={<>
          <Button icon={<DownloadOutlined />} onClick={() => downloadCsv("発注一覧", list.map((r) => ({ 発注No: r.code, 種別: r.kind, 受注No: r.orderCode, 工事名称: r.orderName, 発注先: r.vendor, 件名: r.title, 発注日: r.issueDate, 金額: r.amount, 状態: r.status, 送信: r.sendStatus })))}>データ出力</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setInit({ issueDate: dayjs().format("YYYY-MM-DD") })}>発注入力</Button>
        </>} />
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Input.Search placeholder="発注No.・件名・発注先・工事" allowClear className="!w-[300px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
          <Segmented value={kind} onChange={(v) => setKind(v as string)} options={["全て", "工事発注", "機器発注", "アズビル発注"]} />
          <Select allowClear placeholder="状態" className="w-[140px]" value={st} onChange={setSt} options={["下書き", "承認待ち", "承認済", "差戻し", "未送信", "送信済", "エラー"].map((v) => ({ value: v, label: v }))} />
          <Popconfirm title={`${sendable.length}件を送信しますか?`} disabled={!sendable.length} onConfirm={async () => { if (await call("POST", "/api/purchase-orders/send", { ids: sendable.map((r) => r.id) }, { success: "BtoB / WebEDI へ送信しました" })) setSel([]); }}>
            <Button className="ml-auto" type="primary" ghost icon={<CloudUploadOutlined />} disabled={!sendable.length} loading={loading}>発注確定・送信 ({sendable.length})</Button>
          </Popconfirm>
        </div>
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 1200 }}
          rowSelection={{ selectedRowKeys: sel, onChange: (k) => setSel(k as number[]), getCheckboxProps: (r) => ({ disabled: !(r.status === "承認済" && ["未送信", "エラー"].includes(r.sendStatus)) }) }}
          rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/purchase-orders/${r.id}`, onClick: () => router.push(`/purchase-orders/${r.id}`) }) as React.HTMLAttributes<HTMLElement>}
          columns={[
            { title: "発注No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
            { title: "発注日", dataIndex: "issueDate", width: 110, render: ymd, sorter: (a, b) => a.issueDate.localeCompare(b.issueDate) },
            { title: "種別", dataIndex: "kind", width: 110 },
            { title: "工事", key: "o", ellipsis: true, render: (_, r) => <div><div className="font-medium">{r.orderName}</div><div className="text-xs text-mute">{r.orderCode}</div></div> },
            { title: "発注先", dataIndex: "vendor", width: 170 }, { title: "件名", dataIndex: "title", width: 200, ellipsis: true },
            { title: "発注金額", dataIndex: "amount", align: "right", width: 140, render: (v) => <Money v={v} />, sorter: (a, b) => a.amount - b.amount },
            { title: "検収", dataIndex: "rate", width: 130, render: (v) => <Progress value={v} /> },
            { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
            { title: "BtoB/EDI", dataIndex: "sendStatus", width: 90, render: (v) => <StatusTag s={v} /> },
          ]} />
      </Card>
      <PoEditor open={!!init} onClose={() => setInit(null)} init={init ?? {}} opts={opts} />
    </>
  );
}
