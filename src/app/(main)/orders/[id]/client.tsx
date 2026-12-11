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
type Invoice = { id: number; code: string; title: string; issueDate: string; dueDate: string; amount: number; tax: number; received: number; status: string; kind: string; requestedBy: number | null; rejectReason: string | null; nasPath: string | null; note: string | null; closingId: number | null };
type Meeting = { id: number; kind: string; planDate: string | null; heldDate: string | null; status: string; attendees: string | null; minutes: string | null; orderId: number };

type Props = {
  user: { id: number; role: string }; tab: string; order: OrderSummary;
  building: { id: number; name: string; address: string | null } | null; deal: { id: number; code: string; name: string } | null;
  budgets: Budget[]; pos: Po[]; invoices: Invoice[]; meetings: Meeting[]; approvals: ApprovalRow[];
  history: Parameters<typeof HistoryList>[0]["rows"]; alarms: Alarm[]; cost: { costItem: string; budget: number; actual: number }[];
  labor: { name: string; hours: number; overtime: number; amount: number }[]; opts: Options;
  forecastPlan: Record<string, number> | null;
  completionCheck: { unbilled: number; uninspected: number };
  purchased: { poCode: string; kind: string; vendor: string | null; status: string; name: string; spec: string | null; qty: number; unit: string | null; unitPrice: number; amount: number }[];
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
          { key: "forecast", label: "原価予測", children: <ForecastTab {...p} /> },
          { key: "meetings", label: "会議記録", children: <MeetingsTab {...p} /> },
          { key: "history", label: "履歴・コメント", children: <div className="grid gap-6 lg:grid-cols-2"><div><h3 className="mb-3 font-bold">変更履歴</h3><HistoryList rows={p.history} /></div><div><h3 className="mb-3 font-bold">コメント</h3><Comments type="order" id={o.id} /></div></div> },
        ]} />
      </Card>
    </>
  );
}

/* ───────── 受注/現場情報 ───────── */
const OPS = ["admin", "ops", "ga_mgr", "ga"];

function InfoTab({ order: o, building, deal, opts, approval, user, completionCheck }: Props & { approval?: ApprovalRow }) {
  const { call, loading } = useApi();
  const [edit, setEdit] = useState(false);
  const [done, setDone] = useState(false);
  const [check, setCheck] = useState(false);
  const parent = o.parentOrderId ? opts.orders.find((x) => x.value === o.parentOrderId) : null;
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
        {o.status === "承認済" && o.completion === "未成" && <Button icon={<CheckCircleOutlined />} onClick={() => setDone(true)}>竣工確認</Button>}
        {o.status === "承認済" && OPS.includes(user.role) && <Button onClick={() => setCheck(true)}>注文書照合{o.poMatch !== "未照合" && " (再照合)"}</Button>}
      </div>
      {o.status === "差戻し" && approval && <Alert type="error" showIcon title="受注登録が差戻されました" description={approval.steps.find((s) => s.status === "差戻し")?.comment} />}
      <DL items={[
        ["受注No.", o.code], ["工事名称", o.name], ["客先", o.customer], ["建物", building ? <Link href={`/buildings/${building.id}`}>{building.name}</Link> : "—"],
        ["商談", deal ? <Link href={`/deals/${deal.id}`}>{deal.code}</Link> : "—"], ["工事区分", o.kind], ["受注金額 (税抜)", <Money key="a" v={o.contractAmount} strong />], ["受注時予算", <Money key="b" v={o.orderBudget} />],
        ["契約日", ymd(o.contractDate)], ["契約工期", `${ymd(o.startDate)} 〜 ${ymd(o.endDate)}`], ["営業担当", o.sales], ["工事担当", o.manager], ["施工部署", o.dept], ["計上基準", o.recognition],
        ["登録区分", <span key="rt">{o.regType}{parent && <> (元工事 <Link href={`/orders/${parent.value}`}>{parent.label}</Link>)</>}</span>], ["竣工日", ymd(o.completedDate)],
        ["客先注文番号", o.clientPoNo], ["客先注文書 NAS", o.clientPoPath && <span key="np" className="font-mono text-sm">{o.clientPoPath}</span>],
        ["注文書照合", <span key="pm"><StatusTag s={o.poMatch === "一致" ? "照合済" : o.poMatch} />{o.poMatchNote && <span className="ml-1 text-sub">{o.poMatchNote}</span>}</span>], ["注文請書", o.ackReturned ? "返送済" : "未返送"],
        ["現場住所", o.site], ["備考", o.note],
      ]} />
      {o.status === "承認済" && o.poMatch === "未照合" && <Note tone="warn">受注承認済です。業務で客先注文書との照合 (金額・工期・注文番号) と注文請書の返送確認を行ってください。</Note>}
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
      <FormModal open={done} title="竣工確認" loading={loading} onCancel={() => setDone(false)} initial={{ completedDate: dayjs().format("YYYY-MM-DD") }}
        fields={[{ name: "completedDate", label: "竣工日", type: "date", required: true }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/orders/${o.id}`, { completion: "完成", progress: 100, completedDate: v.completedDate }, { success: "竣工を確定しました (完成)" })) setDone(false); }}>
        <div className="flex flex-col gap-2">
          {completionCheck.uninspected > 0 && <Note tone="warn">承認済発注の未検収残が {yen(completionCheck.uninspected)} あります。検収漏れがないか確認してください。</Note>}
          {completionCheck.unbilled > 0 && <Note tone="warn">受注金額に対する請求残が {yen(completionCheck.unbilled)} あります。完工請求の依頼を忘れずに。</Note>}
          {!completionCheck.uninspected && !completionCheck.unbilled && <Note>未検収・未請求はありません。</Note>}
          <Note>竣工後はこの工事への発注はできません。売上月締の対象月は請求日で決まります。</Note>
        </div>
      </FormModal>
      <FormModal open={check} title="注文書照合 (業務)" loading={loading} onCancel={() => setCheck(false)}
        initial={{ poMatch: o.poMatch === "未照合" ? "一致" : o.poMatch, poMatchNote: o.poMatchNote, clientPoNo: o.clientPoNo, clientPoPath: o.clientPoPath, ackReturned: o.ackReturned }}
        fields={[{ name: "poMatch", label: "照合結果", type: "select", options: ["一致", "差異あり"], required: true, span: 8 }, { name: "clientPoNo", label: "客先注文番号", span: 8 }, { name: "ackReturned", label: "注文請書 返送済", type: "switch", span: 8 },
          { name: "clientPoPath", label: "客先注文書 NAS Path", span: 24 }, { name: "poMatchNote", label: "差異の内容・対応", type: "textarea", span: 24 }]}
        onSubmit={async (v) => { if (await call("POST", `/api/orders/${o.id}/po-check`, v, { success: "注文書照合を記録しました" })) setCheck(false); }}>
        <Note>受注金額 {yen(o.contractAmount)} · 工期 {ymd(o.startDate)}〜{ymd(o.endDate)} と客先注文書の内容を照合してください。</Note>
      </FormModal>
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
  const [imp, setImp] = useState(false);
  const [tsv, setTsv] = useState("工種\t費目\t内容\t数量\t単位\t単価\n中央監視設備\t機器費(アズビル)\t中央監視装置一式\t1\t式\t50000000\n計装配線工事\t外注費\t配線工事一式\t1\t式\t38000000");
  /** Excel からコピーした表 (タブ区切り) を予算明細に取り込む */
  const importTsv = () => {
    const rows = tsv.split(/\r?\n/).map((l) => l.split("\t")).filter((c) => c.length >= 6 && !/^工種/.test(c[0]));
    if (!rows.length) return;
    setItems(rows.map((c) => ({ workType: c[0].trim(), costItem: c[1].trim(), description: c[2].trim(), vendorId: null, qty: Number(c[3]) || 1, unit: c[4].trim() || "式", unitPrice: Number(String(c[5]).replace(/[^\d]/g, "")) || 0 })));
    setImp(false);
  };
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
          {editable && <Button onClick={() => setImp(true)}>Excel取込</Button>}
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
      <Modal open={imp} title="Excel から予算明細を取込" okText="取込 (明細を置き換え)" onCancel={() => setImp(false)} onOk={importTsv} width={760}>
        <p className="mb-2 text-sub">Excel の予算表 (工種・費目・内容・数量・単位・単価 の 6 列) を選択してコピーし、下に貼り付けてください。取込後に「保存」で確定します。</p>
        <Input.TextArea rows={10} className="font-mono" value={tsv} onChange={(e) => setTsv(e.target.value)} />
      </Modal>
      <Modal open={newOpen} title="実行予算の新しい版を作成" onCancel={() => setNewOpen(false)} okText="作成" confirmLoading={loading}
        onOk={async () => { if (await call("POST", `/api/orders/${o.id}/budgets`, { reason: reason || "初版" }, { success: "新しい版を作成しました" })) { setNewOpen(false); setVer((budgets[0]?.version ?? 0) + 1); } }}>
        <p className="mb-2 text-sub">最新版の明細をコピーして下書きを作成します。</p>
        <Input.TextArea rows={2} placeholder="変更理由 (例: 追加工事の発生、機器単価の改定)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}

/* ───────── 発注 ───────── */
function PurchaseTab({ order: o, pos, opts, purchased }: Props) {
  const router = useRouter();
  const [init, setInit] = useState<PoInit | null>(null);
  const [view, setView] = useState<"po" | "items">("po");
  if (view === "items") return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2"><Segmented value={view} onChange={(v) => setView(v as "po")} options={[{ label: "発注伝票", value: "po" }, { label: "購入品リスト", value: "items" }]} /></div>
      <Table size="middle" rowKey={(r) => `${r.poCode}-${r.name}-${r.qty}`} dataSource={purchased} pagination={false} columns={[
        { title: "発注No.", dataIndex: "poCode", width: 130 }, { title: "種別", dataIndex: "kind", width: 110 }, { title: "発注先", dataIndex: "vendor", width: 160 },
        { title: "品名・作業内容", dataIndex: "name" }, { title: "仕様", dataIndex: "spec" }, { title: "数量", dataIndex: "qty", align: "right", width: 80 }, { title: "単位", dataIndex: "unit", width: 70 },
        { title: "単価", dataIndex: "unitPrice", align: "right", width: 130, render: (v) => <Money v={v} /> }, { title: "金額", dataIndex: "amount", align: "right", width: 140, render: (v) => <Money v={v} /> },
        { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
      ]} summary={(rs) => <Table.Summary.Row><Table.Summary.Cell index={0} colSpan={8}>合計</Table.Summary.Cell><Table.Summary.Cell index={8} align="right"><Money v={rs.reduce((a, r) => a + r.amount, 0)} /></Table.Summary.Cell><Table.Summary.Cell index={9} /></Table.Summary.Row>} />
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div><Segmented value={view} onChange={(v) => setView(v as "items")} options={[{ label: "発注伝票", value: "po" }, { label: "購入品リスト", value: "items" }]} /></div>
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
type BillForm = { title: string; kind: string; amount: number; issueDate: string; dueDate: string; nasPath?: string | null; note?: string | null };
function BillingTab({ order: o, invoices, user }: Props) {
  const { call, loading } = useApi();
  const [form, setForm] = useState<{ mode: "new" | "resubmit"; inv?: Invoice; init: Record<string, unknown> } | null>(null);
  const ops = OPS.includes(user.role);
  const live = invoices.filter((x) => x.status !== "差戻し");
  const billed = live.reduce((a, x) => a + x.amount, 0);
  const issued = invoices.filter((x) => ["発行済", "一部入金", "入金済"].includes(x.status)).reduce((a, x) => a + x.amount, 0);
  const earned = Math.round((o.contractAmount * o.progress) / 100);
  const openNew = () => setForm({ mode: "new", init: {
    title: `${o.name} ${o.completion === "完成" ? "完工請求" : `出来高請求 第${live.length + 1}回`}`, kind: o.completion === "完成" ? "完工請求" : "出来高請求",
    amount: o.completion === "完成" ? o.contractAmount - billed : Math.max(0, earned - billed), issueDate: dayjs().format("YYYY-MM-DD"), dueDate: dayjs().add(1, "month").endOf("month").format("YYYY-MM-DD"),
  } });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-4 md:grid-cols-4">
        <Kpi label="契約額 (税抜)" value={yen(o.contractAmount)} sub={`出来高 ${yen(earned)} (進捗 ${o.progress}%)`} />
        <Kpi label="請求累計 (依頼含む・税抜)" value={yen(billed)} color="teal" sub={`うち発行済 ${yen(issued)}`} />
        <Kpi label="請求残 (契約額 − 累計)" value={yen(o.contractAmount - billed)} color={o.completion === "完成" && o.contractAmount - billed > 0 ? "err" : "warn"} sub={`未請求出来高 ${yen(Math.max(0, earned - billed))}`} />
        <Kpi label="入金済 (税込)" value={yen(o.received)} color="ok" />
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-sub">{ops ? "業務: 請求書を作成 → 発行。営業からの請求依頼は「受付」してから発行します。" : "営業: 請求依頼を送信 → 業務が内容を確認して請求書を発行します。"}</span>
        <Button className="ml-auto" type="primary" icon={<PlusOutlined />} disabled={o.status !== "承認済" || o.contractAmount - billed <= 0} onClick={openNew}>{ops ? "請求書作成" : "請求依頼"}</Button>
      </div>
      <Table<Invoice> rowKey="id" size="middle" dataSource={invoices} pagination={false} scroll={{ x: 1000 }}
        expandable={{ rowExpandable: (r) => !!(r.rejectReason || r.note || r.nasPath), expandedRowRender: (r) => <div className="text-sm">
          {r.note && <div>依頼内容: {r.note}</div>}{r.nasPath && <div>請求書 NAS: <span className="font-mono">{r.nasPath}</span></div>}{r.rejectReason && <div className="text-err">差戻し理由: {r.rejectReason}</div>}</div> }}
        columns={[
          { title: "請求No.", dataIndex: "code", width: 140, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "件名", dataIndex: "title", ellipsis: true }, { title: "区分", dataIndex: "kind", width: 100 }, { title: "請求日", dataIndex: "issueDate", width: 110, render: ymd }, { title: "支払期日", dataIndex: "dueDate", width: 110, render: ymd },
          { title: "請求額 (税込)", key: "t", align: "right", width: 140, render: (_, r) => <Money v={r.amount + r.tax} /> },
          { title: "入金済", dataIndex: "received", align: "right", width: 130, render: (v) => <Money v={v} /> },
          { title: "状態", dataIndex: "status", width: 110, render: (v, r) => <span className="flex gap-1"><StatusTag s={["発行済", "一部入金"].includes(v) && dayjs(r.dueDate).isBefore(dayjs()) ? "期日超過" : v} />{r.closingId && <Tag>締め済</Tag>}</span> },
          { title: "", key: "a", width: 150, render: (_, r) => <div className="flex gap-1">
            {ops && r.status === "依頼中" && <Button size="small" type="primary" loading={loading} onClick={() => call("PATCH", `/api/invoices/${r.id}`, { action: "accept" }, { success: "受付しました" })}>受付</Button>}
            {ops && r.status === "未発行" && <Popconfirm title="請求書を発行し売上計上しますか?" onConfirm={() => call("POST", `/api/invoices/${r.id}/issue`, undefined, { success: "請求書を発行し売上計上しました" })}><Button size="small" type="primary">発行</Button></Popconfirm>}
            {r.status === "差戻し" && (r.requestedBy === user.id || ops) && <Button size="small" onClick={() => setForm({ mode: "resubmit", inv: r, init: { ...r } })}>修正して再依頼</Button>}
            {["依頼中", "差戻し", "未発行"].includes(r.status) && (r.requestedBy === user.id || ops) && <Popconfirm title="この請求を取消しますか?" onConfirm={() => call("DELETE", `/api/invoices/${r.id}`, undefined, { success: "取消しました" })}><Button size="small" danger>取消</Button></Popconfirm>}
          </div> },
        ]} />
      <FormModal open={!!form} title={form?.mode === "resubmit" ? `請求依頼の修正 — ${form.inv?.code}` : ops ? "請求書作成" : "請求依頼"} loading={loading} initial={form?.init} onCancel={() => setForm(null)}
        fields={[
          { name: "title", label: "件名", required: true, span: 24 }, { name: "kind", label: "請求区分", type: "select", options: ["出来高請求", "完工請求"], required: true, span: 8 },
          { name: "amount", label: "今回請求額 (税抜)", type: "money", required: true, span: 16, extra: `契約額 ${yen(o.contractAmount)} − 今回以外の請求累計 ${yen(billed - (form?.inv?.amount ?? 0))} = 請求残 ${yen(o.contractAmount - billed + (form?.inv?.amount ?? 0))}` },
          { name: "issueDate", label: "請求日", type: "date", required: true, span: 8 }, { name: "dueDate", label: "入金予定日 (支払期日)", type: "date", required: true, span: 8 },
          { name: "nasPath", label: "請求書 NAS Path", span: 24 }, { name: "note", label: ops ? "備考" : "依頼内容 (客先との調整事項など)", type: "textarea", span: 24 },
        ]}
        onSubmit={async (v) => {
          const data = v as unknown as BillForm;
          const ok = form?.mode === "resubmit"
            ? await call("PATCH", `/api/invoices/${form.inv!.id}`, { action: "resubmit", data }, { success: "再依頼しました" })
            : await call("POST", "/api/invoices", { orderId: o.id, ...data }, { success: ops ? "請求書を作成しました (未発行)" : "請求依頼を送信しました。業務の受付後に発行されます" });
          if (ok) setForm(null);
        }} />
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

/* ───────── 原価予測 (SC25) ───────── */
function ForecastTab({ order: o, cost, forecastPlan }: Props) {
  const { call, loading } = useApi();
  const [plan, setPlan] = useState<Record<string, number>>(() => forecastPlan ?? Object.fromEntries(cost.map((c) => [c.costItem, Math.max(0, c.budget - c.actual)])));
  const rows = cost.map((c) => ({ ...c, plan: plan[c.costItem] ?? 0, forecast: c.actual + (plan[c.costItem] ?? 0) }));
  const fc = rows.reduce((a, r) => a + r.forecast, 0);
  const gp = o.contractAmount - fc;
  return (
    <div className="flex flex-col gap-4">
      <Note>実績 (前月まで) ＋ 今後の予定 で、期末の原価と粗利を予測します。予測が厳しい工事は担当者へ毎月出来高の見直しを依頼します。</Note>
      <div className="grid gap-4 md:grid-cols-4">
        <Kpi label="受注金額" value={yen(o.contractAmount)} />
        <Kpi label="実行予算" value={yen(o.budget)} color="teal" />
        <Kpi label="予測原価 (期末)" value={yen(fc)} color={fc > o.budget ? "err" : "warn"} sub={fc > o.budget ? `予算超過 ${yen(fc - o.budget)}` : `予算内 (残 ${yen(o.budget - fc)})`} />
        <Kpi label="予測粗利" value={yen(gp)} color={gp / o.contractAmount < 0.15 ? "err" : "ok"} sub={`粗利率 ${pct(gp / o.contractAmount)}`} />
      </div>
      <Table size="middle" rowKey="costItem" pagination={false} dataSource={rows} columns={[
        { title: "費目", dataIndex: "costItem" }, { title: "実行予算", dataIndex: "budget", align: "right", render: (v) => <Money v={v} /> },
        { title: "実績 (前月まで)", dataIndex: "actual", align: "right", render: (v) => <Money v={v} /> },
        { title: "今後の予定", dataIndex: "plan", align: "right", width: 200, render: (v, r) => <InputNumber className="!w-full" min={0} step={10000} value={v} onChange={(x) => setPlan({ ...plan, [r.costItem]: Number(x ?? 0) })} formatter={(x) => `${x}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} /> },
        { title: "予測 (期末)", dataIndex: "forecast", align: "right", render: (v, r) => <span className={v > r.budget ? "font-bold text-err" : ""}><Money v={v} /></span> },
        { title: "予算差", key: "d", align: "right", render: (_, r) => <span className={r.budget - r.forecast < 0 ? "text-err" : "text-ok"}>{yen(r.budget - r.forecast)}</span> },
      ]} />
      <div className="flex justify-end"><Button type="primary" loading={loading} onClick={() => call("PUT", `/api/orders/${o.id}/forecast`, { plan }, { success: "原価予測を保存しました" })}>予測を保存</Button></div>
    </div>
  );
}
