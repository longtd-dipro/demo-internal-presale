"use client";
import { useEffect, useState } from "react";
import { Button, Card, Col, DatePicker, Drawer, Form, Input, Modal, Popconfirm, Row, Segmented, Select, Space, Table, Tag, Upload } from "antd";
import { EditOutlined, EyeOutlined, PaperClipOutlined, PlusOutlined, RollbackOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DL, Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import LineItems from "@/components/LineItems";
import FormModal from "@/components/FormModal";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";
import type { ApprovalRow, Options } from "@/lib/server/queries";

type Item = { useDate: string; account: string; description: string; amount: number; receipt: boolean };
type Att = { name: string; type: string; size: number; data?: string };
type Row = {
  id: number; code: string; kind: string; title: string; employeeId: number; employee: string | null; orderId: number | null; orderCode: string | null; applyDate: string; amount: number; status: string;
  note: string | null; payee: string | null; advanceId: number | null; attachments: Att[]; items: Item[]; approval: ApprovalRow | null;
  payMethod: string | null; paidAt: string | null; settledAt: string | Date | null; settleNote: string | null;
};
type Adv = { id: number; code: string; title: string; amount: number; employeeId: number; status: string; settledAt: string | Date | null };

/** ETA: 仮払申請・支払依頼書・経費入力・旅費交通費精算書(販管/現場)・交際費会議費清算書・経費精算書兼立替金清算書・公的資格取得費用・健康診断予防接種・転勤単身手当 */
const KINDS = ["旅費交通費", "交際費・会議費", "経費精算", "公的資格取得費用", "健康診断・予防接種", "転勤・単身手当", "仮払申請", "支払依頼"];
const ACC: Record<string, string> = { 旅費交通費: "旅費交通費", 交際費: "交際費", "交際費・会議費": "交際費", 経費精算: "消耗品費", 公的資格取得費用: "消耗品費", "健康診断・予防接種": "消耗品費", "転勤・単身手当": "旅費交通費", 仮払申請: "旅費交通費", 支払依頼: "消耗品費" };
const canOffset = (k: string) => !["仮払申請", "支払依頼"].includes(k);

export default function ExpensesClient({ rows, opts, userId, ga, openId, openNew, advances }: { rows: Row[]; opts: Options; userId: number; ga: boolean; openId?: number; openNew?: boolean; advances: Adv[] }) {
  const { call, loading } = useApi();
  const [kind, setKind] = useState("全て");
  const [scope, setScope] = useState(ga ? "全社" : "自分");
  const [sel, setSel] = useState<number | null>(openId ?? null);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [preview, setPreview] = useState<Att | null>(null);
  const [pay, setPay] = useState<"pay" | "settle" | null>(null);
  const list = rows.filter((r) => (kind === "全て" || r.kind === kind || (kind === "交際費・会議費" && r.kind === "交際費")) && (scope === "全社" || r.employeeId === userId));
  const cur = rows.find((r) => r.id === sel) ?? null;
  useEffect(() => { if (openNew) setEdit("new"); }, [openNew]);
  const adv = cur?.advanceId ? advances.find((a) => a.id === cur.advanceId) : null;

  return (
    <>
      <PageHeader title="経費・申請書" sc="SC49-58" desc="仮払申請・支払依頼・経費精算・旅費交通費・交際費会議費・各種立替金清算書を申請 → 承認 → 総務が仕訳・振込 (経費精算データ作成)"
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit("new")}>新規申請</Button>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="承認待ち" value={list.filter((r) => r.status === "承認待ち").length} unit="件" color="warn" />
        <Kpi label="差戻し" value={list.filter((r) => r.status === "差戻し").length} unit="件" color="err" />
        <Kpi label="支払待ち (承認済)" value={yen(list.filter((r) => r.status === "承認済").reduce((a, r) => a + r.amount, 0))} color="teal" />
        <Kpi label="今月 申請額" value={yen(list.filter((r) => r.applyDate >= dayjs().startOf("month").format("YYYY-MM-DD")).reduce((a, r) => a + r.amount, 0))} />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Segmented value={kind} onChange={(v) => setKind(v as string)} options={["全て", ...KINDS]} />
          {ga && <Segmented value={scope} onChange={(v) => setScope(v as string)} options={["全社", "自分"]} />}
        </div>
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 15, hideOnSinglePage: true }} rowClassName={() => "row-click"} onRow={(r) => ({ onClick: () => setSel(r.id) })} scroll={{ x: 1000 }} columns={[
          { title: "申請No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "種別", dataIndex: "kind", width: 140 }, { title: "件名", dataIndex: "title", ellipsis: true, render: (v, r) => <span>{v}{r.attachments.length > 0 && <PaperClipOutlined className="ml-1 text-mute" />}</span> },
          { title: "申請者", dataIndex: "employee", width: 110 }, { title: "現場", dataIndex: "orderCode", width: 120, render: (v) => v ?? "—（販管）" }, { title: "申請日", dataIndex: "applyDate", width: 110, render: ymd },
          { title: "金額", dataIndex: "amount", align: "right", width: 120, render: (v) => <Money v={v} /> }, { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
        ]} />
      </Card>

      <Drawer open={!!cur} onClose={() => setSel(null)} size={720} title={cur && <span>{cur.code} <StatusTag s={cur.status} /></span>}
        extra={cur && <Space wrap>
          {cur.employeeId === userId && ["下書き", "差戻し"].includes(cur.status) && <>
            <Button icon={<EditOutlined />} onClick={() => setEdit(cur)}>修正</Button>
            <Popconfirm title="削除しますか?" onConfirm={async () => { if (await call("DELETE", `/api/expenses/${cur.id}`, undefined, { success: "削除しました" })) setSel(null); }}><Button danger>削除</Button></Popconfirm>
            <Button type="primary" icon={<SendOutlined />} loading={loading} onClick={() => call("POST", "/api/submit", { type: "expense", id: cur.id }, { success: "申請しました" })}>申請</Button>
          </>}
          {cur.employeeId === userId && cur.status === "承認待ち" && cur.approval && <>
            <Popconfirm title="申請を取り下げますか? (承認前のみ)" onConfirm={() => call("POST", `/api/approvals/${cur.approval!.id}`, { action: "withdraw" }, { success: "取り下げました" })}><Button>取り下げ</Button></Popconfirm>
            <Popconfirm title="申請を取り戻して修正しますか?" onConfirm={() => call("POST", `/api/approvals/${cur.approval!.id}`, { action: "recall" }, { success: "取り戻しました" })}><Button icon={<RollbackOutlined />}>取り戻し</Button></Popconfirm>
          </>}
          {ga && cur.status === "承認済" && !cur.advanceId && cur.kind === "仮払申請" && <Button type="primary" onClick={() => setPay("pay")}>支給を登録</Button>}
          {ga && cur.status === "承認済" && !cur.advanceId && cur.kind !== "仮払申請" && <Button type="primary" loading={loading} onClick={() => call("PATCH", `/api/expenses/${cur.id}`, { action: "pay" }, { success: "支払済にしました" })}>支払済にする</Button>}
          {ga && cur.status === "承認済" && !!cur.advanceId && <Button type="primary" onClick={() => setPay("settle")}>差額精算を完了</Button>}
        </Space>}>
        {cur && <div className="flex flex-col gap-5">
          <DL cols={1} items={[["種別", cur.kind], ["件名", cur.title], ["申請者", cur.employee], ["現場", cur.orderCode ?? "—（販管費）"], ["申請日", ymd(cur.applyDate)], ["金額", <Money key="m" v={cur.amount} strong />],
            ...(cur.payee ? [["支払先", cur.payee] as [string, React.ReactNode]] : []),
            ...(adv ? [["仮払消込", <span key="a">{adv.code} 仮払 {yen(adv.amount)} → 精算差額 <b className={adv.amount - cur.amount >= 0 ? "text-ok" : "text-err"}>{adv.amount - cur.amount >= 0 ? `返金 ${yen(adv.amount - cur.amount)}` : `追加支給 ${yen(cur.amount - adv.amount)}`}</b></span>] as [string, React.ReactNode]] : []),
            ...(cur.paidAt ? [[cur.kind === "仮払申請" ? "支給実績" : "支払", `${ymd(cur.paidAt)} ${cur.payMethod ?? ""}`] as [string, React.ReactNode]] : []),
            ...(cur.kind === "仮払申請" && cur.status === "支払済" ? [["精算", cur.settledAt ? `精算済 (${cur.settleNote ?? ""})` : <span key="s" className="text-warn">未精算 — 使用額を経費精算で申請してください</span>] as [string, React.ReactNode]] : []),
            ...(cur.advanceId && cur.settledAt ? [["差額精算", cur.settleNote] as [string, React.ReactNode]] : []),
            ["備考", cur.note]]} />
          <LineItems<Item> rows={cur.items} readOnly onChange={() => {}} blank={() => cur.items[0]} cols={[{ key: "useDate", title: "利用日" }, { key: "account", title: "勘定科目" }, { key: "description", title: "内容" }, { key: "amount", title: "金額", type: "money" }]} />
          <div><div className="mb-2 font-bold">添付ファイル (領収書・電子帳簿保存法対応)</div>
            {cur.attachments.length === 0 ? <span className="text-mute">なし</span> : cur.attachments.map((a) => (
              <div key={a.name} className="mb-1.5 flex items-center gap-2 rounded-md border border-line px-3 py-2"><PaperClipOutlined /><span className="flex-1">{a.name}</span><span className="text-xs text-mute">{Math.round(a.size / 1024)} KB</span>
                <Button size="small" icon={<EyeOutlined />} onClick={() => setPreview(a)}>プレビュー</Button></div>))}
          </div>
          {cur.approval && <div><div className="mb-3 font-bold">承認ルート</div><ApprovalRoute applicant={cur.approval.applicant} createdAt={cur.approval.createdAt} steps={cur.approval.steps} /></div>}
        </div>}
      </Drawer>

      <FormModal open={pay === "pay" && !!cur} title={`仮払の支給実績 — ${cur?.code ?? ""}`} loading={loading} onCancel={() => setPay(null)} initial={{ payMethod: "振込", paidAt: dayjs().format("YYYY-MM-DD") }}
        fields={[{ name: "payMethod", label: "支給方法", type: "select", options: ["振込", "現金"], required: true }, { name: "paidAt", label: "支給日", type: "date", required: true }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/expenses/${cur!.id}`, { action: "pay", ...v }, { success: "支給実績を登録しました" })) setPay(null); }}>
        <Note>支給額 {yen(cur?.amount ?? 0)}。使用後、申請者が経費精算でこの仮払を選択して精算します。</Note>
      </FormModal>
      <FormModal open={pay === "settle" && !!cur} title={`仮払の差額精算 — ${cur?.code ?? ""}`} loading={loading} onCancel={() => setPay(null)} initial={{ payMethod: "振込", paidAt: dayjs().format("YYYY-MM-DD") }}
        fields={[{ name: "payMethod", label: adv && adv.amount - (cur?.amount ?? 0) > 0 ? "返金方法" : "追加支給方法", type: "select", options: ["振込", "現金"] }, { name: "paidAt", label: "処理日", type: "date", required: true }, { name: "note", label: "確認記録 (入金確認・領収書番号など)", span: 24 }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/expenses/${cur!.id}`, { action: "settle", ...v }, { success: "差額精算を完了しました" })) setPay(null); }}>
        {adv && cur && <Note tone={adv.status !== "支払済" ? "err" : "info"}>
          {adv.status !== "支払済" ? `仮払 ${adv.code} の支給実績が未登録です。先に支給を登録してください。` :
            <>仮払 {adv.code} {yen(adv.amount)} − 実使用額 {yen(cur.amount)} = <b>{adv.amount - cur.amount > 0 ? `返金 ${yen(adv.amount - cur.amount)} (申請者 → 会社)` : adv.amount - cur.amount < 0 ? `追加支給 ${yen(cur.amount - adv.amount)} (会社 → 申請者)` : "差額なし"}</b></>}
        </Note>}
      </FormModal>
      <ExpenseEditor open={edit !== null} row={edit === "new" ? null : edit} opts={opts} advances={advances.filter((a) => a.employeeId === userId && ((a.status === "支払済" && !a.settledAt) || (edit !== null && edit !== "new" && a.id === edit.advanceId)))} onClose={() => setEdit(null)} onSaved={(id) => { setEdit(null); setSel(id); }} />
      <Modal open={!!preview} title={`ファイルプレビュー — ${preview?.name ?? ""}`} footer={null} width={860} onCancel={() => setPreview(null)}>
        {preview?.data && preview.type.startsWith("image/") && <img src={preview.data} alt={preview.name} className="mx-auto max-h-[70vh]" />}
        {preview?.data && preview.type === "application/pdf" && <iframe src={preview.data} className="h-[70vh] w-full" title={preview.name} />}
        {(!preview?.data || (!preview.type.startsWith("image/") && preview.type !== "application/pdf")) && <Note>このファイル形式はプレビューできません ({preview?.type || "不明"})。</Note>}
      </Modal>
    </>
  );
}

function ExpenseEditor({ open, row, opts, advances, onClose, onSaved }: { open: boolean; row: Row | null; opts: Options; advances: Adv[]; onClose: () => void; onSaved: (id: number) => void }) {
  const [form] = Form.useForm();
  const { call, loading } = useApi();
  const [items, setItems] = useState<Item[]>([]);
  const [atts, setAtts] = useState<Att[]>([]);
  const [session, setSession] = useState(0);
  const [initial, setInitial] = useState<Record<string, unknown>>({});
  const [payeeNew, setPayeeNew] = useState(false);
  const kind = Form.useWatch("kind", form) as string | undefined;
  const advanceId = Form.useWatch("advanceId", form) as number | undefined;
  useEffect(() => {
    if (!open) return;
    setInitial(row ? { ...row, applyDate: dayjs(row.applyDate), kind: row.kind === "交際費" ? "交際費・会議費" : row.kind } : { kind: "旅費交通費", applyDate: dayjs() });
    setItems(row ? row.items : [{ useDate: dayjs().format("YYYY-MM-DD"), account: "旅費交通費", description: "", amount: 0, receipt: true }]);
    setAtts(row?.attachments ?? []);
    setSession((n) => n + 1);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = items.reduce((a, i) => a + Number(i.amount || 0), 0);
  const adv = advances.find((a) => a.id === advanceId);
  const addFile = (f: File) => {
    if (f.size > 2_000_000) return false;
    const reader = new FileReader();
    reader.onload = () => setAtts((x) => [...x, { name: f.name, type: f.type, size: f.size, data: String(reader.result) }]);
    reader.readAsDataURL(f);
    return false;
  };
  const save = async () => {
    const v = await form.validateFields();
    const body = { ...v, applyDate: v.applyDate.format("YYYY-MM-DD"), orderId: v.orderId ?? null, payee: v.payee ?? null, advanceId: v.advanceId ?? null, attachments: atts, items: items.map((i) => ({ ...i, amount: Number(i.amount) })) };
    const r = await call<{ id: number }>(row ? "PUT" : "POST", row ? `/api/expenses/${row.id}` : "/api/expenses", body, { success: "保存しました。内容を確認して「申請」してください" });
    if (r) onSaved(row ? row.id : r.id);
  };
  return (
    <Modal open={open} title={row ? "申請書の修正" : "新規申請"} width={940} okText="一時保存 (下書き)" cancelText="キャンセル" confirmLoading={loading} onCancel={onClose} onOk={save} destroyOnHidden>
      <Form key={session} form={form} layout="vertical" className="pt-2" initialValues={initial} onValuesChange={(c) => { if (c.kind) setItems((it) => it.map((x) => ({ ...x, account: ACC[c.kind] }))); }}>
        <Row gutter={16}>
          <Col span={8}><Form.Item name="kind" label="申請種別" rules={[{ required: true }]}><Select options={KINDS.map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
          <Col span={16}><Form.Item name="title" label="件名" rules={[{ required: true }]}><Input placeholder="例: 大阪出張 (新幹線・宿泊)" /></Form.Item></Col>
          <Col span={8}><Form.Item name="applyDate" label="申請日" rules={[{ required: true }]} extra="申請者・所属は自動入力"><DatePicker className="!w-full" /></Form.Item></Col>
          <Col span={16}><Form.Item name="orderId" label="現場 (工事を選択・現場経費の場合)" extra="未選択の場合は販管費として計上"><Select allowClear showSearch={{ optionFilterProp: "label" }} options={opts.openOrders} /></Form.Item></Col>
          {kind === "支払依頼" && <Col span={24}>
            <Form.Item label="支払先 (スポット)" required extra="10万円以上は承認ルートに部長が加わります">
              <div className="flex gap-2">
                <Form.Item name="payee" noStyle rules={[{ required: true, message: "支払先を選択してください" }]}><Select className="flex-1" showSearch={{ optionFilterProp: "label" }} options={opts.spotPayees} placeholder="登録済みのスポット支払先から選択" /></Form.Item>
                <Button icon={<PlusOutlined />} onClick={() => setPayeeNew(true)}>新規追加</Button>
              </div>
            </Form.Item>
          </Col>}
          {kind && canOffset(kind) && advances.length > 0 && <Col span={24}><Form.Item name="advanceId" label="仮払消込 (対象の仮払申請)"><Select allowClear options={advances.map((a) => ({ value: a.id, label: `${a.code} ${a.title} ${yen(a.amount)}` }))} /></Form.Item></Col>}
          <Col span={24}><Form.Item name="note" label="備考"><Input.TextArea rows={2} /></Form.Item></Col>
        </Row>
      </Form>
      <LineItems<Item> rows={items} onChange={setItems} blank={() => ({ useDate: dayjs().format("YYYY-MM-DD"), account: ACC[form.getFieldValue("kind")] ?? "旅費交通費", description: "", amount: 0, receipt: true })}
        cols={[{ key: "useDate", title: "利用日", type: "date", width: 150 }, { key: "account", title: "勘定科目", type: "select", options: opts.accounts, width: 160 }, { key: "description", title: "内容 (区間・相手先など)" }, { key: "amount", title: "金額", type: "money", width: 140 }]} />
      <div className="mt-3 flex items-center justify-end gap-4">
        {adv && <Tag color={adv.amount - total >= 0 ? "success" : "warning"}>仮払 {yen(adv.amount)} との差額 精算 {yen(total - adv.amount)}</Tag>}
        <span>合計 <b className="ml-2 text-lg tnum">{yen(total)}</b></span>
      </div>
      <div className="mt-3">
        <Upload beforeUpload={addFile} showUploadList={false} accept="image/*,application/pdf" multiple><Button icon={<PaperClipOutlined />}>領収書・ファイルを添付 (2MB まで)</Button></Upload>
        <div className="mt-2 flex flex-wrap gap-2">{atts.map((a) => <Tag key={a.name} closable onClose={() => setAtts((x) => x.filter((y) => y.name !== a.name))}>{a.name}</Tag>)}</div>
      </div>
      <FormModal open={payeeNew} title="スポット支払先 新規追加" width={560} onCancel={() => setPayeeNew(false)}
        fields={[{ name: "name", label: "支払先名", required: true, span: 24 }, { name: "bank", label: "振込先 (銀行・支店・口座)", span: 24 }]}
        onSubmit={async (v) => {
          const code = `SP${Date.now().toString().slice(-6)}`;
          if (await call("POST", "/api/crud/masters", { category: "spot_payee", code, name: v.name, extra: { bank: String(v.bank ?? "") } }, { success: "支払先を追加しました" })) { form.setFieldsValue({ payee: v.name }); setPayeeNew(false); }
        }} />
    </Modal>
  );
}
