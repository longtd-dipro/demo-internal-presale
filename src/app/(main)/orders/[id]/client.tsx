"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Slider, Space, Table, Tabs, Tag } from "antd";
import { CheckCircleOutlined, CopyOutlined, EditOutlined, PlusOutlined, SaveOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DL, Kpi, Money, Note, PageHeader, Progress, StatusTag } from "@/components/ui";
import FormModal from "@/components/FormModal";
import LineItems from "@/components/LineItems";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import Comments from "@/components/domain/Comments";
import HistoryList from "@/components/domain/HistoryList";
import PoEditor, { type PoInit, type PoLine } from "@/components/domain/PoEditor";
import AlarmList from "@/components/domain/AlarmList";
import { useApi } from "@/components/useApi";
import { orderFields } from "../client";
import { oku, pct, yen, ymd } from "@/lib/format";
import type { Alarm, ApprovalRow, Options, OrderSummary } from "@/lib/server/queries";

type BudgetItem = { workType: string; costItem: string; description: string | null; vendorId: number | null; qty: number; unit: string | null; unitPrice: number };
type Budget = { id: number; version: number; status: string; reason: string | null; total: number; createdAt: Date | string; approvedAt: Date | string | null; items: (BudgetItem & { id: number; amount: number })[] };
type Po = { id: number; code: string; kind: string; costItem: string; title: string; vendorId: number; vendor: string | null; issueDate: string; deliveryDate: string | null; amount: number; status: string; sendStatus: string; specialNote: string | null; inspected: number; rate: number; items: PoLine[] };
type Invoice = { id: number; code: string; title: string; issueDate: string; dueDate: string; amount: number; tax: number; received: number; status: string };
type Meeting = { id: number; kind: string; planDate: string | null; heldDate: string | null; status: string; attendees: string | null; minutes: string | null; orderId: number };

type Props = {
  user: { id: number; role: string }; tab: string; order: OrderSummary;
  building: { id: number; name: string; address: string | null } | null; deal: { id: number; code: string; name: string } | null;
  budgets: Budget[]; pos: Po[]; invoices: Invoice[]; meetings: Meeting[]; approvals: ApprovalRow[];
  history: Parameters<typeof HistoryList>[0]["rows"]; alarms: Alarm[]; cost: { costItem: string; budget: number; actual: number }[];
  labor: { name: string; hours: number; overtime: number; amount: number }[]; opts: Options;
};

export default function OrderDetailClient(p: Props) {
  const router = useRouter();
  const { order: o } = p;
  const [tab, setTab] = useState(p.tab);
  const go = (k: string) => { setTab(k); router.replace(`/orders/${o.id}?tab=${k}`, { scroll: false }); };
  const orderApproval = p.approvals.find((a) => a.targetType === "order");

  return (
    <>
      <PageHeader
        title={<>{o.name} <StatusTag s={o.completion} /> <StatusTag s={o.status} /></>}
        desc={<span className="font-mono">{o.code}</span>}
        sc="SC14"
        extra={<Link href="/orders"><Button>一覧へ戻る</Button></Link>}
      />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="受注金額" value={oku(o.contractAmount)} unit="億円" sub={o.customer} />
        <Kpi label={`実行予算 (第${o.budgetVersion || "—"}版)`} value={o.budget ? oku(o.budget) : "—"} unit={o.budget ? "億円" : ""} color="teal" sub={o.budget ? `予定粗利 ${yen(o.contractAmount - o.budget)} (${pct((o.contractAmount - o.budget) / o.contractAmount)})` : "未承認"} />
        <Kpi label="原価実績" value={oku(o.cost)} unit="億円" color={o.costRate >= 0.9 ? "err" : "warn"} sub={`予算消化 ${o.budget ? pct(o.costRate) : "—"}`} />
        <Kpi label="請求済 / 入金済" value={oku(o.billed)} unit="億円" color="ok" sub={`入金 ${yen(o.received)}`} />
        <Kpi label="進捗 (実績 / 計画)" value={`${o.progress}%`} color={o.plannedProgress - o.progress >= 10 ? "err" : "pri"} sub={`計画 ${o.plannedProgress}% · 工期 ${ymd(o.endDate)}`} />
      </div>
      {p.alarms.length > 0 && <Card size="small" styles={{ body: { padding: 0 } }}><AlarmList items={p.alarms} /></Card>}

      <Card styles={{ body: { paddingTop: 4 } }}>
        <Tabs activeKey={tab} onChange={go} items={[
          { key: "info", label: "受注/現場情報", children: <InfoTab {...p} approval={orderApproval} /> },
          { key: "budget", label: <span>実行予算 {o.budgetPending && <Tag color="warning" variant="filled">承認待ち</Tag>}</span>, children: <BudgetTab {...p} /> },
          { key: "purchase", label: `発注 (${p.pos.length})`, children: <PurchaseTab {...p} /> },
          { key: "billing", label: "請求・入金", children: <BillingTab {...p} /> },
          { key: "cost", label: "原価実績", children: <CostTab {...p} /> },
          { key: "meetings", label: "会議記録", children: <MeetingsTab {...p} /> },
          { key: "history", label: "履歴・コメント", children: <div className="grid gap-6 lg:grid-cols-2"><div><h3 className="mb-3 font-bold">変更履歴</h3><HistoryList rows={p.history} /></div><div><h3 className="mb-3 font-bold">コメント</h3><Comments type="order" id={o.id} /></div></div> },
        ]} />
      </Card>
    </>
  );
}

/* ───────── 受注/現場情報 ───────── */
function InfoTab({ order: o, building, deal, opts, approval }: Props & { approval?: ApprovalRow }) {
  const { call, loading } = useApi();
  const [edit, setEdit] = useState(false);
  const [prog, setProg] = useState(o.progress);
  const fields = useMemo(() => orderFields(opts).filter((f) => f.name !== "dealId"), [opts]);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        <Button icon={<EditOutlined />} onClick={() => setEdit(true)}>受注情報を編集</Button>
        {["下書き", "差戻し"].includes(o.status) && (
          <Popconfirm title="受注登録の承認を申請しますか?" onConfirm={() => call("POST", "/api/submit", { type: "order", id: o.id }, { success: "承認申請しました" })}>
            <Button type="primary" icon={<SendOutlined />} loading={loading}>受注登録を申請</Button>
          </Popconfirm>
        )}
        {o.status === "承認済" && o.completion === "未成" && (
          <Popconfirm title="竣工として完成区分を「完成」にしますか?" description="以降、この工事への発注はできません" onConfirm={() => call("PATCH", `/api/orders/${o.id}`, { completion: "完成", progress: 100 }, { success: "完成にしました" })}>
            <Button icon={<CheckCircleOutlined />}>竣工 (完成区分を完成に)</Button>
          </Popconfirm>
        )}
      </div>
      {o.status === "差戻し" && approval && <Alert type="error" showIcon title="受注登録が差戻されました" description={approval.steps.find((s) => s.status === "差戻し")?.comment} />}
      <DL items={[
        ["受注No.", o.code], ["工事名称", o.name], ["客先", o.customer], ["建物", building ? <Link href={`/buildings/${building.id}`}>{building.name}</Link> : "—"],
        ["商談", deal ? <Link href={`/deals/${deal.id}`}>{deal.code}</Link> : "—"], ["工事区分", o.kind], ["受注金額 (税抜)", <Money key="a" v={o.contractAmount} strong />], ["受注時予算", <Money key="b" v={o.orderBudget} />],
        ["契約日", ymd(o.contractDate)], ["契約工期", `${ymd(o.startDate)} 〜 ${ymd(o.endDate)}`], ["営業担当", o.sales], ["工事担当", o.manager], ["施工部署", o.dept], ["計上基準", o.recognition],
        ["現場住所", o.site], ["備考", o.note],
      ]} />
      <div className="max-w-[560px] rounded-lg border border-line p-4">
        <div className="mb-1 font-bold">進捗率の更新</div>
        <div className="flex items-center gap-4">
          <Slider className="flex-1" value={prog} onChange={setProg} disabled={o.completion === "完成"} />
          <InputNumber value={prog} min={0} max={100} suffix="%" onChange={(v) => setProg(v ?? 0)} disabled={o.completion === "完成"} />
          <Button type="primary" disabled={prog === o.progress} loading={loading} onClick={() => call("PATCH", `/api/orders/${o.id}`, { progress: prog }, { success: "進捗を更新しました" })}>更新</Button>
        </div>
        <div className="text-xs text-mute">計画進捗 (工期経過): {o.plannedProgress}%</div>
      </div>
      {approval && <div><div className="mb-3 font-bold">受注登録 承認ルート ({approval.code})</div><ApprovalRoute applicant={approval.applicant} createdAt={approval.createdAt} steps={approval.steps} /></div>}
      <FormModal open={edit} title="受注情報の編集" fields={fields} initial={o as unknown as Record<string, unknown>} loading={loading} onCancel={() => setEdit(false)}
        onSubmit={async (v) => { if (await call("PATCH", `/api/orders/${o.id}`, v, { success: "保存しました" })) setEdit(false); }}>
        {o.status === "承認済" && <Note tone="warn">承認済みの受注金額を変更すると、受注登録の再申請が必要になります。</Note>}
      </FormModal>
    </div>
  );
}

/* ───────── 実行予算 (版管理) ───────── */
function BudgetTab({ order: o, budgets, opts, approvals }: Props) {
  const { call, loading } = useApi();
  const [ver, setVer] = useState<number | undefined>(budgets[0]?.version);
  const b = budgets.find((x) => x.version === ver) ?? budgets[0];
  const [items, setItems] = useState<BudgetItem[]>(b?.items ?? []);
  const [cur, setCur] = useState(b?.id);
  const [newOpen, setNewOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (b && b.id !== cur) { setCur(b.id); setItems(b.items); }

  const prev = b ? budgets.find((x) => x.version < b.version && x.status === "承認済") : undefined;
  const editable = b && ["下書き", "差戻し"].includes(b.status);
  const total = items.reduce((a, x) => a + Math.round(x.qty * x.unitPrice), 0);
  const dirty = b && JSON.stringify(items) !== JSON.stringify(b.items);
  const approval = b && approvals.find((a) => a.targetType === "budget" && a.targetId === b.id);
  const vendorOpts = opts.suppliers.map((v) => ({ value: v.value, label: v.label }));
  const byCost = Object.entries(items.reduce<Record<string, number>>((m, x) => ({ ...m, [x.costItem]: (m[x.costItem] ?? 0) + Math.round(x.qty * x.unitPrice) }), {}));

  const save = () => call("PUT", `/api/budgets/${b!.id}`, { items: items.map((i) => ({ workType: i.workType, costItem: i.costItem, description: i.description, vendorId: i.vendorId, qty: i.qty, unit: i.unit, unitPrice: i.unitPrice })) }, { success: "予算明細を保存しました" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {budgets.length > 0 && <Segmented value={b?.version} onChange={(v) => setVer(v as number)} options={budgets.map((x) => ({ value: x.version, label: `第${x.version}版` }))} />}
        {b && <StatusTag s={b.status} />}
        {b?.reason && <span className="text-sm text-sub">変更理由: {b.reason}</span>}
        <div className="ml-auto flex gap-2">
          <Button icon={<CopyOutlined />} onClick={() => setNewOpen(true)}>{budgets.length ? "新しい版を作成" : "実行予算を作成"}</Button>
          {editable && <Button icon={<SaveOutlined />} disabled={!dirty} loading={loading} onClick={save}>保存</Button>}
          {editable && (
            <Popconfirm title={`第${b.version}版の承認を申請しますか?`} onConfirm={async () => { if (dirty) await save(); await call("POST", "/api/submit", { type: "budget", id: b.id }, { success: "承認申請しました" }); }}>
              <Button type="primary" icon={<SendOutlined />} loading={loading}>承認申請</Button>
            </Popconfirm>
          )}
          {b?.status === "下書き" && <Popconfirm title="この版を削除しますか?" onConfirm={() => call("DELETE", `/api/budgets/${b.id}`, undefined, { success: "削除しました" })}><Button danger>削除</Button></Popconfirm>}
        </div>
      </div>
      {!b && <Note>実行予算はまだありません。「実行予算を作成」から第1版を作成してください。</Note>}
      {b && (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <Kpi label="実行予算 合計" value={yen(editable ? total : b.total)} color="teal" sub={prev ? <>前回承認版比 <span className={(editable ? total : b.total) - prev.total > 0 ? "text-err" : "text-ok"}>{(editable ? total : b.total) - prev.total >= 0 ? "+" : ""}{yen((editable ? total : b.total) - prev.total)}</span></> : "初版"} />
            <Kpi label="受注金額" value={yen(o.contractAmount)} />
            <Kpi label="予定粗利" value={yen(o.contractAmount - (editable ? total : b.total))} color="ok" sub={`粗利率 ${pct((o.contractAmount - (editable ? total : b.total)) / o.contractAmount)}`} />
            <Kpi label="受注時予算 (営業) との差" value={yen((editable ? total : b.total) - o.orderBudget)} color="warn" />
          </div>
          <LineItems<BudgetItem> rows={items} onChange={setItems} readOnly={!editable}
            blank={() => ({ workType: opts.workTypes[0]?.value ?? "", costItem: "外注費", description: "", vendorId: null, qty: 1, unit: "式", unitPrice: 0 })}
            compare={(r, i) => { const pv = prev?.items[i]; return pv && pv.unitPrice !== r.unitPrice ? "unitPrice" : undefined; }}
            cols={[
              { key: "workType", title: "工種", type: "select", options: opts.workTypes, width: 150 },
              { key: "costItem", title: "費目", type: "select", options: opts.costItems, width: 150 },
              { key: "description", title: "内容", width: 220 },
              { key: "vendorId", title: "業者", type: "select", options: vendorOpts, width: 180 },
              { key: "qty", title: "数量", type: "number", width: 80 },
              { key: "unit", title: "単位", type: "select", options: opts.units, width: 80 },
              { key: "unitPrice", title: "単価", type: "money", width: 140 },
              { key: "amount" as keyof BudgetItem & string, title: "金額", computed: (r) => Math.round(r.qty * r.unitPrice), width: 140 },
            ]} />
          <div className="flex flex-wrap gap-2">{byCost.map(([k, v]) => <Tag key={k} className="!px-2.5 !py-1">{k} <b className="ml-1 tnum">{yen(v)}</b></Tag>)}</div>
          {approval && <div><div className="mb-3 font-bold">承認ルート ({approval.code})</div><ApprovalRoute applicant={approval.applicant} createdAt={approval.createdAt} steps={approval.steps} /></div>}
        </>
      )}
      <Modal open={newOpen} title="実行予算の新しい版を作成" onCancel={() => setNewOpen(false)} okText="作成" confirmLoading={loading}
        onOk={async () => { if (await call("POST", `/api/orders/${o.id}/budgets`, { reason: reason || "初版" }, { success: "新しい版を作成しました" })) { setNewOpen(false); setVer((budgets[0]?.version ?? 0) + 1); } }}>
        <p className="mb-2 text-sub">最新版の明細をコピーして下書きを作成します。</p>
        <Input.TextArea rows={2} placeholder="変更理由 (例: 追加工事の発生、機器単価の改定)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}

/* ───────── 発注 ───────── */
function PurchaseTab({ order: o, pos, opts }: Props) {
  const router = useRouter();
  const [init, setInit] = useState<PoInit | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-sm text-sub">発注済 (承認済) <b className="text-ink tnum">{yen(o.ordered)}</b> / 実行予算 <b className="text-ink tnum">{yen(o.budget)}</b></span>
        <Button className="ml-auto" type="primary" icon={<PlusOutlined />} disabled={o.completion === "完成"} onClick={() => setInit({ orderId: o.id, issueDate: dayjs().format("YYYY-MM-DD") })}>発注入力</Button>
      </div>
      <Table<Po> rowKey="id" size="middle" dataSource={pos} pagination={false} rowClassName={() => "row-click"} onRow={(r) => ({ "data-href": `/purchase-orders/${r.id}`, onClick: () => router.push(`/purchase-orders/${r.id}`) }) as React.HTMLAttributes<HTMLElement>}
        columns={[
          { title: "発注No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "種別", dataIndex: "kind", width: 110 }, { title: "発注先", dataIndex: "vendor", width: 170 }, { title: "件名", dataIndex: "title", ellipsis: true },
          { title: "発注金額", dataIndex: "amount", align: "right", width: 140, render: (v) => <Money v={v} /> },
          { title: "検収 (出来高)", key: "ins", width: 160, render: (_, r) => <Progress value={r.rate} /> },
          { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
          { title: "BtoB/EDI", dataIndex: "sendStatus", width: 90, render: (v) => <StatusTag s={v} /> },
        ]}
        summary={(rows) => <Table.Summary.Row><Table.Summary.Cell index={0} colSpan={4}>合計</Table.Summary.Cell><Table.Summary.Cell index={4} align="right"><Money v={rows.reduce((a, r) => a + r.amount, 0)} /></Table.Summary.Cell><Table.Summary.Cell index={5} colSpan={3} /></Table.Summary.Row>} />
      <PoEditor open={!!init} onClose={() => setInit(null)} init={init ?? {}} opts={opts} />
    </div>
  );
}

/* ───────── 請求・入金 ───────── */
function BillingTab({ order: o, invoices }: Props) {
  const { call, loading } = useApi();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const billed = invoices.reduce((a, x) => a + x.amount, 0);
  const earned = Math.round((o.contractAmount * o.progress) / 100);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-4 md:grid-cols-4">
        <Kpi label="出来高 (進捗ベース)" value={yen(earned)} sub={`進捗 ${o.progress}%`} />
        <Kpi label="請求累計 (税抜)" value={yen(billed)} color="teal" sub={`請求残 ${yen(o.contractAmount - billed)}`} />
        <Kpi label="未請求出来高" value={yen(Math.max(0, earned - billed))} color={earned - billed > o.contractAmount * 0.15 ? "err" : "warn"} />
        <Kpi label="入金済 (税込)" value={yen(o.received)} color="ok" />
      </div>
      <div className="flex"><Button className="ml-auto" type="primary" icon={<PlusOutlined />} disabled={o.status !== "承認済"}
        onClick={() => { form.setFieldsValue({ title: `${o.name} 出来高請求 第${invoices.length + 1}回`, amount: Math.max(0, earned - billed), issueDate: dayjs(), dueDate: dayjs().add(1, "month").endOf("month") }); setOpen(true); }}>請求書作成</Button></div>
      <Table<Invoice> rowKey="id" size="middle" dataSource={invoices} pagination={false} columns={[
        { title: "請求No.", dataIndex: "code", width: 140, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
        { title: "件名", dataIndex: "title", ellipsis: true }, { title: "請求日", dataIndex: "issueDate", width: 110, render: ymd }, { title: "支払期日", dataIndex: "dueDate", width: 110, render: ymd },
        { title: "請求額 (税込)", key: "t", align: "right", width: 150, render: (_, r) => <Money v={r.amount + r.tax} /> },
        { title: "入金済", dataIndex: "received", align: "right", width: 140, render: (v) => <Money v={v} /> },
        { title: "状態", dataIndex: "status", width: 100, render: (v, r) => <StatusTag s={v !== "入金済" && dayjs(r.dueDate).isBefore(dayjs()) && v !== "未発行" ? "期日超過" : v} /> },
        { title: "", key: "a", width: 90, render: (_, r) => r.status === "未発行" && <Button size="small" type="primary" loading={loading} onClick={() => call("POST", `/api/invoices/${r.id}/issue`, undefined, { success: "請求書を発行し売上計上しました" })}>発行</Button> },
      ]} />
      <Modal open={open} title="請求書作成" onCancel={() => setOpen(false)} okText="作成 (未発行)" confirmLoading={loading}
        onOk={async () => { const v = await form.validateFields(); if (await call("POST", "/api/invoices", { orderId: o.id, title: v.title, amount: v.amount, issueDate: v.issueDate.format("YYYY-MM-DD"), dueDate: v.dueDate.format("YYYY-MM-DD") }, { success: "請求書を作成しました" })) setOpen(false); }}>
        <Form form={form} layout="vertical">
          <Form.Item name="title" label="件名" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="amount" label="請求額 (税抜)" rules={[{ required: true }]} extra={`請求残 ${yen(o.contractAmount - billed)}`}><InputNumber className="!w-full" min={1} prefix="¥" formatter={(x) => `${x}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} /></Form.Item>
          <Space><Form.Item name="issueDate" label="請求日" rules={[{ required: true }]}><DatePicker /></Form.Item><Form.Item name="dueDate" label="支払期日" rules={[{ required: true }]}><DatePicker /></Form.Item></Space>
        </Form>
      </Modal>
    </div>
  );
}

/* ───────── 原価実績 ───────── */
function CostTab({ order: o, cost, labor }: Props) {
  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <div>
        <h3 className="mb-2 font-bold">費目別 予算 vs 実績</h3>
        <Table size="middle" rowKey="costItem" pagination={false} dataSource={cost} columns={[
          { title: "費目", dataIndex: "costItem" }, { title: "実行予算", dataIndex: "budget", align: "right", render: (v) => <Money v={v} /> },
          { title: "原価実績", dataIndex: "actual", align: "right", render: (v) => <Money v={v} /> },
          { title: "残予算", key: "r", align: "right", render: (_, r) => <span className={r.budget - r.actual < 0 ? "font-bold text-err" : ""}><Money v={r.budget - r.actual} /></span> },
          { title: "消化率", key: "p", width: 160, render: (_, r) => (r.budget ? <Progress value={(r.actual / r.budget) * 100} tone={r.actual / r.budget >= 0.9 ? "err" : undefined} /> : "—") },
        ]} summary={() => <Table.Summary.Row><Table.Summary.Cell index={0}>合計</Table.Summary.Cell><Table.Summary.Cell index={1} align="right"><Money v={o.budget} /></Table.Summary.Cell><Table.Summary.Cell index={2} align="right"><Money v={o.cost} /></Table.Summary.Cell><Table.Summary.Cell index={3} align="right"><Money v={o.budget - o.cost} /></Table.Summary.Cell><Table.Summary.Cell index={4}>{pct(o.costRate)}</Table.Summary.Cell></Table.Summary.Row>} />
        <Note>原価実績 = 検収済の発注 (出来高) + 出面工数 × 労務単価 + 在庫払出 + 承認済の現場経費</Note>
      </div>
      <div>
        <h3 className="mb-2 font-bold">出面 (自社労務)</h3>
        <Table size="small" rowKey="name" pagination={false} dataSource={labor} columns={[
          { title: "作業者", dataIndex: "name" }, { title: "定時(h)", dataIndex: "hours", align: "right" }, { title: "残業(h)", dataIndex: "overtime", align: "right" },
          { title: "労務費", dataIndex: "amount", align: "right", render: (v) => <Money v={v} /> },
        ]} />
      </div>
    </div>
  );
}

/* ───────── 会議記録 ───────── */
function MeetingsTab({ meetings }: Props) {
  const { call, loading } = useApi();
  const [m, setM] = useState<Meeting | null>(null);
  return (
    <>
      <Table<Meeting> rowKey="id" size="middle" pagination={false} dataSource={meetings} columns={[
        { title: "会議", dataIndex: "kind", width: 180 }, { title: "予定日", dataIndex: "planDate", width: 110, render: ymd }, { title: "実施日", dataIndex: "heldDate", width: 110, render: ymd },
        { title: "状態", dataIndex: "status", width: 90, render: (v, r) => <StatusTag s={v === "予定" && r.planDate && dayjs(r.planDate).isBefore(dayjs()) ? "遅延" : v} /> },
        { title: "議事録", dataIndex: "minutes", ellipsis: true }, { title: "", key: "a", width: 110, render: (_, r) => <Button size="small" onClick={() => setM(r)}>{r.status === "完了" ? "議事録" : "実施記録"}</Button> },
      ]} />
      <FormModal open={!!m} title={`${m?.kind ?? ""} — 会議記録 (品質記録)`} loading={loading} onCancel={() => setM(null)} initial={m ? { ...m, heldDate: m.heldDate ?? dayjs().format("YYYY-MM-DD") } : undefined}
        fields={[{ name: "heldDate", label: "実施日", type: "date", required: true }, { name: "attendees", label: "出席者" }, { name: "minutes", label: "議事録", type: "textarea", span: 24 }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/crud/meetings/${m!.id}`, { ...v, status: "完了" }, { success: "会議記録を保存しました" })) setM(null); }} />
    </>
  );
}
