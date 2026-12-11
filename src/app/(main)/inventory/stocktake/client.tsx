"use client";
import { useState } from "react";
import { Button, Card, DatePicker, InputNumber, Popconfirm, Table, Tabs, Tag } from "antd";
import { LockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Item = { id: number; code: string; name: string; unit: string; location: string; qty: number; unitPrice: number };
type Hist = { id: number; code: string; title: string; status: string; amount: number; docDate: string | null; who: string | null; lines: Record<string, unknown>[] };

export default function StocktakeClient({ items, history }: { items: Item[]; history: Hist[] }) {
  const { call, loading } = useApi();
  const [month, setMonth] = useState(dayjs());
  const [counts, setCounts] = useState<Record<number, number | undefined>>({});
  const done = history.some((h) => h.title === `${month.format("YYYY-MM")} 棚卸`);
  const rows = items.map((it) => { const actual = counts[it.id]; const diff = actual === undefined ? null : actual - it.qty; return { ...it, actual, diff, amount: diff === null ? 0 : diff * it.unitPrice }; });
  const entered = rows.filter((r) => r.actual !== undefined).length;
  const diffAmount = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <>
      <PageHeader title="棚卸" sc="SC82・83" desc="実棚数を入力 → 帳簿在庫との差異を計算 → 確定すると在庫を調整し、棚卸データをロックします (Galileopt へ棚卸差異の仕訳を連携)。" />
      <Tabs items={[
        { key: "input", label: "実棚入力", children: (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Kpi label="棚卸対象" value={items.length} unit="品目" />
              <Kpi label="入力済み" value={entered} unit="品目" color="teal" />
              <Kpi label="差異あり" value={rows.filter((r) => r.diff).length} unit="品目" color="warn" />
              <Kpi label="差異金額" value={yen(diffAmount)} color={diffAmount < 0 ? "err" : "ok"} />
            </div>
            <Card styles={{ body: { padding: 0 } }}>
              <div className="flex flex-wrap items-center gap-3 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
                <span className="text-sub">棚卸月</span><DatePicker picker="month" value={month} allowClear={false} onChange={(v) => v && setMonth(v)} />
                <Button onClick={() => setCounts(Object.fromEntries(items.map((i) => [i.id, i.qty])))}>帳簿数をコピー</Button>
                {done && <Tag color="success" icon={<LockOutlined />}>{month.format("YYYY/MM")} は確定済み (ロック)</Tag>}
                <Popconfirm title="棚卸を確定しますか? 在庫数を実棚数に調整し、データをロックします" disabled={done || entered === 0}
                  onConfirm={async () => { if (await call("POST", "/api/inventory/stocktake", { month: month.format("YYYY-MM"), counts: rows.filter((r) => r.actual !== undefined).map((r) => ({ itemId: r.id, qty: r.actual })) }, { success: "棚卸を確定しました" })) setCounts({}); }}>
                  <Button className="ml-auto" type="primary" icon={<LockOutlined />} disabled={done || entered === 0} loading={loading}>棚卸確定 (ロック)</Button>
                </Popconfirm>
              </div>
              <Table rowKey="id" size="middle" pagination={false} dataSource={rows} columns={[
                { title: "品目コード", dataIndex: "code", width: 110, render: (v) => <span className="font-mono text-sm">{v}</span> }, { title: "品名", dataIndex: "name" }, { title: "保管場所", dataIndex: "location", width: 120 },
                { title: "帳簿在庫", dataIndex: "qty", align: "right", width: 110, render: (v, r) => `${v.toLocaleString("ja-JP")} ${r.unit}` },
                { title: "実棚数", key: "a", width: 140, render: (_, r) => <InputNumber className="!w-full" min={0} disabled={done} value={r.actual} onChange={(x) => setCounts({ ...counts, [r.id]: x ?? undefined })} /> },
                { title: "差異", dataIndex: "diff", align: "right", width: 90, render: (v) => (v === null ? "" : <b className={v < 0 ? "text-err" : v > 0 ? "text-ok" : ""}>{v > 0 ? "+" : ""}{v}</b>) },
                { title: "差異金額", dataIndex: "amount", align: "right", width: 130, render: (v) => (v ? <Money v={v} /> : "") },
              ]} />
            </Card>
          </div>
        ) },
        { key: "list", label: `棚卸一覧 (${history.length})`, children: (
          <Card styles={{ body: { padding: 0 } }}>
            {history.length === 0 && <div className="p-6"><Note>確定済みの棚卸はまだありません。</Note></div>}
            <Table rowKey="id" size="middle" pagination={false} dataSource={history} expandable={{ expandedRowRender: (h) => (
              <Table size="small" rowKey="code" pagination={false} dataSource={h.lines as Record<string, unknown>[]} columns={[{ title: "品名", dataIndex: "name" }, { title: "帳簿", dataIndex: "book", align: "right" }, { title: "実棚", dataIndex: "actual", align: "right" }, { title: "差異", dataIndex: "diff", align: "right" }, { title: "差異金額", dataIndex: "amount", align: "right", render: (v) => yen(Number(v)) }]} />
            ) }} columns={[
              { title: "番号", dataIndex: "code", width: 140 }, { title: "棚卸", dataIndex: "title" }, { title: "確定日", dataIndex: "docDate", width: 120, render: ymd }, { title: "確定者", dataIndex: "who", width: 120 },
              { title: "差異金額", dataIndex: "amount", align: "right", width: 140, render: (v) => <Money v={v} /> }, { title: "状態", dataIndex: "status", width: 100, render: (v) => <StatusTag s={v} /> },
            ]} />
          </Card>
        ) },
      ]} />
    </>
  );
}
