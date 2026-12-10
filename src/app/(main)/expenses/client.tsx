"use client";
import { useEffect, useState } from "react";
import { Button, Card, Col, DatePicker, Drawer, Form, Input, Modal, Popconfirm, Row, Segmented, Select, Table } from "antd";
import { PlusOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DL, Kpi, Money, PageHeader, StatusTag } from "@/components/ui";
import LineItems from "@/components/LineItems";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";
import type { ApprovalRow, Options } from "@/lib/server/queries";

type Item = { useDate: string; account: string; description: string; amount: number; receipt: boolean };
type Row = { id: number; code: string; kind: string; title: string; employeeId: number; employee: string | null; orderId: number | null; orderCode: string | null; applyDate: string; amount: number; status: string; note: string | null; items: Item[]; approval: ApprovalRow | null };
const KINDS = ["旅費交通費", "交際費", "経費精算", "仮払申請", "支払依頼"];
const ACC: Record<string, string> = { 旅費交通費: "旅費交通費", 交際費: "交際費", 経費精算: "消耗品費", 仮払申請: "旅費交通費", 支払依頼: "消耗品費" };

export default function ExpensesClient({ rows, opts, userId, ga, openId, openNew }: { rows: Row[]; opts: Options; userId: number; ga: boolean; openId?: number; openNew?: boolean }) {
  const { call, loading } = useApi();
  const [kind, setKind] = useState("全て");
  const [scope, setScope] = useState(ga ? "全社" : "自分");
  const [sel, setSel] = useState<Row | null>(() => rows.find((r) => r.id === openId) ?? null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [form] = Form.useForm();
  const list = rows.filter((r) => (kind === "全て" || r.kind === kind) && (scope === "全社" || r.employeeId === userId));
  const cur = sel ? rows.find((r) => r.id === sel.id) ?? null : null;

  const create = () => { form.resetFields(); form.setFieldsValue({ kind: "旅費交通費", applyDate: dayjs() }); setItems([{ useDate: dayjs().format("YYYY-MM-DD"), account: "旅費交通費", description: "", amount: 0, receipt: true }]); setOpen(true); };
  // ＋ボタン (サイドメニュー) から開いた場合は新規申請を表示
  useEffect(() => { if (openNew) create(); }, [openNew]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHeader title="経費・申請書" sc="SC55" desc="旅費交通費・交際費・経費精算・仮払申請・支払依頼を申請 → 承認 → 総務が仕訳・振込" extra={<Button type="primary" icon={<PlusOutlined />} onClick={create}>新規申請</Button>} />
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
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 15, hideOnSinglePage: true }} rowClassName={() => "row-click"} onRow={(r) => ({ onClick: () => setSel(r) })} columns={[
          { title: "申請No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "種別", dataIndex: "kind", width: 110 }, { title: "件名", dataIndex: "title", ellipsis: true }, { title: "申請者", dataIndex: "employee", width: 120 },
          { title: "現場", dataIndex: "orderCode", width: 120, render: (v) => v ?? "—（販管）" }, { title: "申請日", dataIndex: "applyDate", width: 110, render: ymd },
          { title: "金額", dataIndex: "amount", align: "right", width: 120, render: (v) => <Money v={v} /> }, { title: "状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
        ]} />
      </Card>

      <Drawer open={!!cur} onClose={() => setSel(null)} size={680} title={cur && <span>{cur.code} <StatusTag s={cur.status} /></span>}
        extra={cur && <div className="flex gap-2">
          {cur.employeeId === userId && ["下書き", "差戻し"].includes(cur.status) && <>
            <Popconfirm title="削除しますか?" onConfirm={async () => { if (await call("DELETE", `/api/expenses/${cur.id}`, undefined, { success: "削除しました" })) setSel(null); }}><Button danger>削除</Button></Popconfirm>
            <Button type="primary" icon={<SendOutlined />} loading={loading} onClick={() => call("POST", "/api/submit", { type: "expense", id: cur.id }, { success: "申請しました" })}>申請</Button>
          </>}
          {ga && cur.status === "承認済" && <Button type="primary" loading={loading} onClick={() => call("PATCH", `/api/expenses/${cur.id}`, {}, { success: "支払済にしました" })}>支払済にする</Button>}
        </div>}>
        {cur && <div className="flex flex-col gap-5">
          <DL cols={1} items={[["種別", cur.kind], ["件名", cur.title], ["申請者", cur.employee], ["現場", cur.orderCode ?? "—（販管費）"], ["申請日", ymd(cur.applyDate)], ["金額", <Money key="m" v={cur.amount} strong />], ["備考", cur.note]]} />
          <LineItems<Item> rows={cur.items} readOnly onChange={() => {}} blank={() => cur.items[0]} cols={[{ key: "useDate", title: "利用日" }, { key: "account", title: "勘定科目" }, { key: "description", title: "内容" }, { key: "amount", title: "金額", type: "money" }]} />
          {cur.approval && <div><div className="mb-3 font-bold">承認ルート</div><ApprovalRoute applicant={cur.approval.applicant} createdAt={cur.approval.createdAt} steps={cur.approval.steps} /></div>}
        </div>}
      </Drawer>

      <Modal open={open} title="新規申請" width={900} okText="保存 (下書き)" confirmLoading={loading} onCancel={() => setOpen(false)}
        onOk={async () => {
          const v = await form.validateFields();
          const r = await call<{ id: number }>("POST", "/api/expenses", { ...v, applyDate: v.applyDate.format("YYYY-MM-DD"), orderId: v.orderId ?? null, items: items.map((i) => ({ ...i, amount: Number(i.amount) })) }, { success: "保存しました。内容を確認して「申請」してください" });
          if (r) { setOpen(false); setSel({ id: r.id } as Row); }
        }}>
        <Form form={form} layout="vertical" className="pt-2" onValuesChange={(c) => { if (c.kind) setItems((it) => it.map((x) => ({ ...x, account: ACC[c.kind] }))); }}>
          <Row gutter={16}>
            <Col span={8}><Form.Item name="kind" label="申請種別" rules={[{ required: true }]}><Select options={KINDS.map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
            <Col span={16}><Form.Item name="title" label="件名" rules={[{ required: true }]}><Input placeholder="例: 大阪出張 (新幹線・宿泊)" /></Form.Item></Col>
            <Col span={8}><Form.Item name="applyDate" label="申請日" rules={[{ required: true }]}><DatePicker className="!w-full" /></Form.Item></Col>
            <Col span={16}><Form.Item name="orderId" label="現場 (現場経費の場合)" extra="未選択の場合は販管費として計上"><Select allowClear showSearch={{ optionFilterProp: "label" }} options={opts.openOrders} /></Form.Item></Col>
            <Col span={24}><Form.Item name="note" label="備考"><Input.TextArea rows={2} /></Form.Item></Col>
          </Row>
        </Form>
        <LineItems<Item> rows={items} onChange={setItems} blank={() => ({ useDate: dayjs().format("YYYY-MM-DD"), account: ACC[form.getFieldValue("kind")] ?? "旅費交通費", description: "", amount: 0, receipt: true })}
          cols={[{ key: "useDate", title: "利用日", type: "date", width: 150 }, { key: "account", title: "勘定科目", type: "select", options: opts.accounts, width: 160 }, { key: "description", title: "内容 (区間・相手先など)" }, { key: "amount", title: "金額", type: "money", width: 140 }]} />
        <div className="mt-3 text-right">合計 <b className="ml-2 text-lg tnum">{yen(items.reduce((a, i) => a + Number(i.amount || 0), 0))}</b></div>
      </Modal>
    </>
  );
}
