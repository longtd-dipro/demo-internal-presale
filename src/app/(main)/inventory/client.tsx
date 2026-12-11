"use client";
import { useState } from "react";
import { Button, Card, Table, Tabs, Tag } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import CrudTable from "@/components/CrudTable";
import FormModal from "@/components/FormModal";
import { Kpi, Money, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Item = { id: number; code: string; name: string; maker: string | null; category: string; unit: string; location: string; qty: number; unitPrice: number; minQty: number };
type Move = { id: number; kind: string; qty: number; moveDate: string; note: string | null; item: string; unit: string; orderCode: string | null; user: string | null; status: string; inspectResult: string | null };

export default function InventoryClient({ items, moves, opts, canInspect }: { items: Item[]; moves: Move[]; opts: Options; canInspect: boolean }) {
  const { call, loading } = useApi();
  const [mv, setMv] = useState<Item | null>(null);
  const [insp, setInsp] = useState<Move | null>(null);
  const waiting = moves.filter((m) => m.kind === "入庫" && ["検品待ち", "要確認"].includes(m.status));
  const value = items.reduce((a, i) => a + i.qty * i.unitPrice, 0);
  const low = items.filter((i) => i.qty < i.minQty);
  return (
    <>
      <PageHeader title="在庫管理" sc="SC74" desc="一般・アズビル機器の在庫。現場への払出は工事原価へ自動振替されます。"
        extra={<>
          <Button href="/docs/stock_request">在庫出荷依頼</Button><Button href="/docs/equip_request">機器出荷依頼</Button><Button href="/docs/equip_receipt">入庫リスト</Button>
          <Button href="/reports/stock_checklist">入出庫チェックリスト</Button><Button type="primary" href="/inventory/stocktake">棚卸</Button>
        </>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="在庫品目" value={items.length} unit="品目" />
        <Kpi label="在庫金額" value={yen(value)} color="teal" />
        <Kpi label="発注点割れ" value={low.length} unit="品目" color="err" sub={low.map((i) => i.name).slice(0, 2).join("、")} />
        <Kpi label="検品待ちの入庫" value={waiting.length} unit="件" color="warn" sub={waiting.map((m) => m.item).slice(0, 2).join("、")} />
        <Kpi label="今月の払出" value={moves.filter((m) => m.kind === "出庫" && m.moveDate >= dayjs().startOf("month").format("YYYY-MM-DD")).length} unit="件" color="warn" />
      </div>
      <Tabs items={[
        { key: "i", label: "在庫一覧", children: (
          <CrudTable<Item> entity="inventory" label="在庫品目" rows={items} searchKeys={["code", "name", "maker", "location"]} defaults={{ category: "一般", unit: "個", location: "本社倉庫", minQty: 0 }}
            fields={[{ name: "code", label: "品目コード", required: true, span: 8 }, { name: "name", label: "品名", required: true, span: 16 }, { name: "maker", label: "メーカー", span: 8 },
              { name: "category", label: "区分", type: "select", options: ["一般", "アズビル"], span: 8 }, { name: "unit", label: "単位", type: "select", options: opts.units.map((u) => u.value), span: 8 },
              { name: "location", label: "保管場所", type: "select", options: ["本社倉庫", "福岡倉庫", "現場仮置き"], span: 8 }, { name: "unitPrice", label: "単価", type: "money", span: 8 }, { name: "minQty", label: "発注点", type: "number", span: 8 }]}
            columns={[
              { title: "品目コード", dataIndex: "code", width: 110, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
              { title: "品名", dataIndex: "name", render: (v, r) => <span className="font-medium">{v}{r.category === "アズビル" && <Tag color="blue" variant="filled" className="!ml-2">アズビル</Tag>}</span> },
              { title: "メーカー", dataIndex: "maker", width: 120 }, { title: "保管場所", dataIndex: "location", width: 110 },
              { title: "在庫数", dataIndex: "qty", align: "right", width: 100, render: (v, r) => <b className={v < r.minQty ? "text-err" : ""}>{v.toLocaleString("ja-JP")} {r.unit}</b> },
              { title: "発注点", dataIndex: "minQty", align: "right", width: 80 }, { title: "単価", dataIndex: "unitPrice", align: "right", width: 110, render: (v) => <Money v={v} /> },
              { title: "在庫金額", key: "v", align: "right", width: 130, render: (_, r) => <Money v={r.qty * r.unitPrice} /> },
              { title: "", key: "mv", width: 90, render: (_, r) => <Button size="small" icon={<SwapOutlined />} onClick={(e) => { e.stopPropagation(); setMv(r); }}>入出庫</Button> },
            ]} />
        ) },
        { key: "m", label: <span>入出庫履歴 {waiting.length > 0 && <Tag color="warning" variant="filled">検品待ち {waiting.length}</Tag>}</span>, children: (
          <Card styles={{ body: { padding: 0 } }}>
            <Table<Move> rowKey="id" size="middle" dataSource={moves} pagination={{ pageSize: 20, hideOnSinglePage: true }} columns={[
              { title: "日付", dataIndex: "moveDate", width: 110, render: ymd }, { title: "区分", dataIndex: "kind", width: 80, render: (v) => <Tag color={v === "入庫" ? "green" : v === "出庫" ? "orange" : "blue"}>{v}</Tag> },
              { title: "品名", dataIndex: "item" }, { title: "数量", key: "q", align: "right", width: 100, render: (_, r) => `${r.qty > 0 && r.kind === "棚卸" ? "+" : ""}${r.qty} ${r.unit}` },
              { title: "払出先 (工事)", dataIndex: "orderCode", width: 130 }, { title: "備考", dataIndex: "note" }, { title: "登録者", dataIndex: "user", width: 100 },
              { title: "状態", key: "st", width: 150, render: (_, r) => r.kind !== "入庫" ? null : <span className="flex items-center gap-1"><StatusTag s={r.status === "確定" ? (r.inspectResult ? "入庫済" : "確定") : r.status} />
                {canInspect && ["検品待ち", "要確認"].includes(r.status) && <Button size="small" type="primary" onClick={() => setInsp(r)}>検品</Button>}</span> },
            ]} />
          </Card>
        ) },
      ]} />
      <FormModal open={!!insp} title={`検品 — ${insp?.item ?? ""} (入庫予定 ${insp?.qty ?? 0}${insp?.unit ?? ""})`} loading={loading} onCancel={() => setInsp(null)} initial={{ result: "良品", qty: insp?.qty }}
        fields={[{ name: "result", label: "検品結果", type: "select", options: ["良品", "要確認"], required: true }, { name: "qty", label: "良品数量 (在庫に加算)", type: "number", required: true }, { name: "note", label: "検品メモ (要確認の内容など)", span: 24 }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/inventory/moves/${insp!.id}`, v, { success: v.result === "良品" ? "入庫を確定し在庫に加算しました" : "要確認として保留しました" })) setInsp(null); }} />
      <FormModal open={!!mv} title={`入出庫 — ${mv?.name ?? ""} (現在 ${mv?.qty ?? 0}${mv?.unit ?? ""})`} loading={loading} onCancel={() => setMv(null)} initial={{ kind: "出庫", moveDate: dayjs().format("YYYY-MM-DD"), inspect: true }}
        fields={[{ name: "kind", label: "区分", type: "select", options: ["入庫", "出庫", "棚卸"], required: true, span: 8 }, { name: "qty", label: "数量 (棚卸は実数)", type: "number", required: true, span: 8 },
          { name: "moveDate", label: "日付", type: "date", required: true, span: 8 }, { name: "inspect", label: "入庫: 検品してから在庫に加算 (倉庫へ受入依頼)", type: "switch", span: 24 },
          { name: "orderId", label: "払出先の工事 (出庫時)", type: "select", options: opts.openOrders, span: 24 }, { name: "note", label: "備考 (入庫時は発注番号・保管場所など)", span: 24 }]}
        onSubmit={async (v) => { if (await call("POST", "/api/inventory/moves", { ...v, itemId: mv!.id }, { success: "登録しました" })) setMv(null); }} />
    </>
  );
}
