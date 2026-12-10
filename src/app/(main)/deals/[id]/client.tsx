"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Table } from "antd";
import { EditOutlined, FileAddOutlined, PlusOutlined, ToolOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DL, Kpi, Money, PageHeader, StatusTag } from "@/components/ui";
import FormModal from "@/components/FormModal";
import HistoryList from "@/components/domain/HistoryList";
import Comments from "@/components/domain/Comments";
import { useApi } from "@/components/useApi";
import { dealFields } from "@/lib/fields";
import { pct, yen, ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Deal = { id: number; code: string; name: string; kind: string; stage: string; rank: string; customerId: number | null; buildingId: number | null; staffId: number | null; amountList: number; amountNet: number; amountCost: number; startDate: string | null; targetDate: string | null; salesMonth: string | null; keyman: string | null; note: string | null };

export default function DealDetailClient({ deal: d, estimates, designs, orders, history, opts }: {
  deal: Deal; estimates: { id: number; code: string; title: string; issueDate: string; amountNet: number; isValid: boolean; status: string }[];
  designs: { id: number; code: string; title: string; requestDate: string; dueDate: string | null; status: string; assignee: string | null }[];
  orders: { id: number; code: string; name: string; status: string }[]; history: Parameters<typeof HistoryList>[0]["rows"]; opts: Options;
}) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [edit, setEdit] = useState(false);
  const [design, setDesign] = useState(false);
  const lbl = (arr: { value: number; label: string }[], v: number | null) => arr.find((x) => x.value === v)?.label ?? "—";
  return (
    <>
      <PageHeader title={<>{d.name} <StatusTag s={d.stage} /></>} desc={<span className="font-mono">{d.code}</span>} sc="SC10"
        extra={<>
          <Button icon={<EditOutlined />} onClick={() => setEdit(true)}>編集</Button>
          <Button icon={<ToolOutlined />} onClick={() => setDesign(true)}>設計依頼</Button>
          <Button icon={<FileAddOutlined />} onClick={() => router.push(`/estimates?deal=${d.id}`)}>見積作成</Button>
          {!orders.length && d.stage !== "失注" && <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push(`/orders?deal=${d.id}`)}>受注登録へ</Button>}
        </>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="商談金額 (定価)" value={yen(d.amountList)} />
        <Kpi label="商談金額 (仕切)" value={yen(d.amountNet)} color="teal" sub={d.amountList ? `仕切率 ${pct(d.amountNet / d.amountList)}` : ""} />
        <Kpi label="粗利金額" value={yen(d.amountNet - d.amountCost)} color="ok" sub={d.amountNet ? `原価率 ${pct(d.amountCost / d.amountNet)}` : ""} />
        <Kpi label="受注確度" value={d.rank} color="warn" sub={`受注目標日 ${ymd(d.targetDate)}`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[7fr_5fr]">
        <Card title="商談情報">
          <DL items={[["商談種別", d.kind], ["商談先", lbl(opts.customers, d.customerId)], ["建物", d.buildingId ? <Link key="b" href={`/buildings/${d.buildingId}`}>{lbl(opts.buildings, d.buildingId)}</Link> : "—"], ["営業担当", lbl(opts.employees, d.staffId)],
            ["商談開始日", ymd(d.startDate)], ["受注目標日", ymd(d.targetDate)], ["売上時期", d.salesMonth], ["キーマン", d.keyman], ["メモ", d.note]]} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="見積台帳" extra={<Link href={`/estimates?deal=${d.id}`}>＋ 見積作成</Link>} styles={{ body: { padding: 0 } }}>
            <Table size="small" rowKey="id" pagination={false} dataSource={estimates} rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/estimates/${r.id}`, onClick: () => router.push(`/estimates/${r.id}`) }) as React.HTMLAttributes<HTMLElement>} columns={[
              { title: "見積番号", dataIndex: "code", render: (v) => <span className="font-mono text-xs">{v}</span> }, { title: "作成日", dataIndex: "issueDate", render: ymd },
              { title: "仕切", dataIndex: "amountNet", align: "right", render: (v) => <Money v={v} /> }, { title: "", dataIndex: "isValid", render: (v) => <StatusTag s={v ? "有効" : "無効"} /> }, { title: "", dataIndex: "status", render: (v) => <StatusTag s={v} /> },
            ]} />
          </Card>
          <Card title="設計依頼" styles={{ body: { padding: 0 } }}>
            <Table size="small" rowKey="id" pagination={false} dataSource={designs} locale={{ emptyText: "設計依頼はありません" }} columns={[
              { title: "番号", dataIndex: "code", render: (v) => <span className="font-mono text-xs">{v}</span> }, { title: "件名", dataIndex: "title", ellipsis: true }, { title: "担当", dataIndex: "assignee" },
              { title: "期限", dataIndex: "dueDate", render: ymd }, { title: "", dataIndex: "status", render: (v) => <StatusTag s={v} /> },
            ]} />
          </Card>
          {orders.length > 0 && <Card title="受注" styles={{ body: { padding: 0 } }}>{orders.map((o) => <Link key={o.id} href={`/orders/${o.id}`} className="flex gap-2 px-4 py-2.5 hover:bg-[#FAFBFD]"><span className="font-mono text-xs text-sub">{o.code}</span><span className="flex-1 text-ink">{o.name}</span><StatusTag s={o.status} /></Link>)}</Card>}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="変更履歴"><HistoryList rows={history} /></Card>
        <Card title="コメント"><Comments type="deal" id={d.id} /></Card>
      </div>
      <FormModal open={edit} title="商談の編集" fields={dealFields(opts)} initial={d as unknown as Record<string, unknown>} loading={loading} onCancel={() => setEdit(false)}
        onSubmit={async (v) => { if (await call("PATCH", `/api/crud/deals/${d.id}`, v, { success: "保存しました" })) setEdit(false); }} />
      <FormModal open={design} title="設計依頼 (営業 → 技術部設計課)" loading={loading} onCancel={() => setDesign(false)}
        initial={{ title: `${d.name} 設計・積算依頼`, requestDate: dayjs().format("YYYY-MM-DD"), dueDate: dayjs().add(14, "day").format("YYYY-MM-DD"), status: "依頼中" }}
        fields={[{ name: "title", label: "件名", required: true, span: 24 }, { name: "assigneeId", label: "設計担当", type: "select", options: opts.employees.filter((e) => e.role.startsWith("tech")) },
          { name: "status", label: "状態", type: "select", options: ["依頼中", "作成中", "完了"] }, { name: "requestDate", label: "依頼日", type: "date", required: true }, { name: "dueDate", label: "期限", type: "date" },
          { name: "content", label: "依頼内容", type: "textarea", span: 24 }]}
        onSubmit={async (v) => { if (await call("POST", "/api/crud/designs", { ...v, dealId: d.id }, { success: "設計依頼を登録しました" })) setDesign(false); }} />
    </>
  );
}
