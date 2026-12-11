"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, Drawer, Form, Input, Modal, Popconfirm, Segmented, Space, Table } from "antd";
import { DownloadOutlined, EditOutlined, PlusOutlined, PrinterOutlined, RollbackOutlined, SendOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DL, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { FormFields, type Field } from "@/components/FormModal";
import LineItems, { type LineCol } from "@/components/LineItems";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import { useApi } from "@/components/useApi";
import { downloadCsv } from "@/lib/csv";
import { CORE_FIELDS, docAmount, docKind, type DocField, type DocKind } from "@/lib/doc-kinds";
import { yen, ymd } from "@/lib/format";
import type { ApprovalRow, Options } from "@/lib/server/queries";

type Row = {
  id: number; kind: string; code: string; title: string; status: string; docDate: string | null; orderId: number | null; vendorId: number | null; amount: number;
  data: Record<string, unknown>; lines: Record<string, unknown>[]; locked: boolean; createdBy: number | null; createdAt: string | Date;
  orderName: string | null; orderCode: string | null; vendorName: string | null; creator: string | null; approval: ApprovalRow | null;
};
type Opt = { value: string | number; label: string };

/** 帳票の項目定義 → フォーム部品の定義 */
function useFieldDefs(k: DocKind, opts: Options) {
  return useMemo(() => {
    const src = (t?: string): Opt[] | undefined => {
      switch (t) {
        case "order": return opts.orders; case "vendor": return opts.vendors; case "customer": return opts.customers; case "supplier": return opts.suppliers;
        case "employee": return opts.employees; case "item": return opts.items; case "account": return opts.accounts;
      }
    };
    const fields: Field[] = k.fields.map((f: DocField) => {
      const options = src(f.type) ?? f.options;
      const type = (["order", "vendor", "customer", "supplier", "employee", "item", "account"].includes(f.type ?? "") ? "select" : f.type) as Field["type"];
      return { name: f.name, label: f.label, type, options, required: f.required, span: f.span ?? 12, extra: f.extra };
    });
    const lineCols: LineCol<Record<string, unknown>>[] = (k.lines?.cols ?? []).map((c) => ({
      key: c.key, title: c.title, width: c.width, type: c.type,
      options: c.options === "item" ? opts.items : c.options === "account" ? opts.accounts : c.options === "employee" ? opts.employees : Array.isArray(c.options) ? c.options.map((x) => ({ value: x, label: x })) : undefined,
    }));
    const a = k.lines?.amount;
    if (a && !("sum" in a)) lineCols.push({ key: "_amount", title: "金額", computed: (r) => Math.round(Number(r[a.qty] ?? 0) * Number(r[a.price] ?? 0)), width: 140 });
    const labelOf = (f: DocField, v: unknown) => {
      if (v === null || v === undefined || v === "") return "";
      const o = src(f.type);
      if (o) return o.find((x) => x.value === v)?.label ?? String(v);
      if (f.type === "money") return yen(Number(v));
      if (f.type === "date") return ymd(String(v));
      return String(v);
    };
    return { fields, lineCols, labelOf };
  }, [k, opts]);
}

export default function DocsClient({ kindKey, rows, opts, userId, openId, openNew, presetVendor }: { kindKey: string; rows: Row[]; opts: Options; userId: number; openId?: number; openNew?: boolean; presetVendor?: number }) {
  const k = docKind(kindKey)!;
  const { fields, lineCols, labelOf } = useFieldDefs(k, opts);
  const { call, loading } = useApi();
  const [st, setSt] = useState("全て");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number | null>(openId ?? null);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  useEffect(() => { if (openNew) setEdit("new"); }, [openNew]);
  const cur = rows.find((r) => r.id === sel) ?? null;
  const statuses = ["全て", ...new Set(rows.map((r) => r.status))];
  const list = rows.filter((r) => (st === "全て" || r.status === st) && (!q || `${r.code}${r.title}${r.orderName ?? ""}${r.vendorName ?? ""}`.includes(q)));
  const val = (r: Row, key: string) => (CORE_FIELDS.includes(key) ? (r as unknown as Record<string, unknown>)[key] : key === "workers" ? r.lines.length : r.data[key]);
  const editable = (r: Row) => !r.locked && !["承認待ち", "承認済", "完了", "確定"].includes(r.status);

  const exportDoc = (r: Row) => downloadCsv(`${k.label}_${r.code}`, [
    ...k.fields.map((f) => ({ 項目: f.label, 値: labelOf(f, val(r, f.name)) })),
    ...r.lines.map((l, i) => ({ 項目: `明細${i + 1}`, 値: (k.lines?.cols ?? []).map((c) => `${c.title}:${l[c.key] ?? ""}`).join(" / ") })),
  ]);

  return (
    <>
      <PageHeader title={k.label} sc={k.sc.length ? `SC${k.sc.join("・")}` : undefined} desc={k.desc}
        extra={<>
          <Button icon={<DownloadOutlined />} onClick={() => downloadCsv(k.label, list.map((r) => Object.fromEntries([["番号", r.code], ["件名", r.title], ["状態", r.status], ...k.list.map((c) => [c.title, c.key === "orderName" ? r.orderName : c.key === "vendorName" ? r.vendorName : val(r, c.key)])])))}>データ出力</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit("new")}>新規作成</Button>
        </>} />
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Input.Search placeholder="番号・件名・工事・取引先" allowClear className="!w-[300px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
          <Segmented value={st} onChange={(v) => setSt(v as string)} options={statuses} />
          <span className="ml-auto text-sm text-mute">{list.length} 件</span>
        </div>
        <Table<Row> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 1000 }} locale={{ emptyText: "データがありません。「新規作成」から登録してください" }}
          rowClassName={() => "row-click"} onRow={(r) => ({ onClick: () => setSel(r.id) })}
          columns={[
            { title: "番号", dataIndex: "code", width: 140, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
            { title: "件名", dataIndex: "title", ellipsis: true, render: (v) => <span className="font-medium">{v}</span> },
            ...k.list.map((c) => ({
              title: c.title, key: c.key, align: (c.money ? "right" : "left") as "right" | "left", width: c.money ? 140 : undefined, ellipsis: true,
              render: (_: unknown, r: Row) => {
                const v = c.key === "orderName" ? r.orderName : c.key === "vendorName" ? r.vendorName : val(r, c.key);
                if (c.money) return <Money v={Number(v ?? 0)} />;
                if (/date|Date/.test(c.key)) return ymd(v as string);
                return (v as string) ?? "";
              },
            })),
            { title: "状態", dataIndex: "status", width: 100, render: (v) => <StatusTag s={v} /> },
            { title: "作成者", dataIndex: "creator", width: 110 },
          ]} />
      </Card>

      <Drawer open={!!cur} onClose={() => setSel(null)} size={820} title={cur && <span>{cur.code} <StatusTag s={cur.status} /></span>}
        extra={cur && <Space wrap>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>印刷</Button>
          {k.export && <Button icon={<DownloadOutlined />} onClick={() => exportDoc(cur)}>Excel出力</Button>}
          {editable(cur) && <Button icon={<EditOutlined />} onClick={() => setEdit(cur)}>修正</Button>}
          {editable(cur) && <Popconfirm title="削除しますか?" onConfirm={async () => { if (await call("DELETE", `/api/docs/${cur.id}`, undefined, { success: "削除しました" })) setSel(null); }}><Button danger>削除</Button></Popconfirm>}
          {k.approval && ["下書き", "差戻し"].includes(cur.status) && <Popconfirm title="承認申請しますか?" onConfirm={() => call("POST", "/api/submit", { type: "document", id: cur.id }, { success: "承認申請しました" })}><Button type="primary" icon={<SendOutlined />} loading={loading}>承認申請</Button></Popconfirm>}
          {k.approval && cur.status === "承認待ち" && cur.approval && cur.createdBy === userId && <Popconfirm title="申請を取り戻して修正できる状態にしますか?" onConfirm={() => call("POST", `/api/approvals/${cur.approval!.id}`, { action: "recall" }, { success: "申請を取り戻しました" })}><Button icon={<RollbackOutlined />}>取り戻し</Button></Popconfirm>}
          {k.followUp && k.followUp.when.includes(cur.status) && <Popconfirm title={k.followUp.confirm} onConfirm={() => call("POST", `/api/docs/${cur.id}/action`, { action: "receive" }, { success: `${k.followUp!.label}しました` })}><Button type="primary" loading={loading}>{k.followUp.label}</Button></Popconfirm>}
          {k.action && k.action.when.includes(cur.status) && <Popconfirm title={k.action.confirm} onConfirm={() => call("POST", `/api/docs/${cur.id}/action`, { action: k.action!.key }, { success: `${k.action!.label}が完了しました` })}><Button type="primary" icon={<ThunderboltOutlined />} loading={loading}>{k.action.label}</Button></Popconfirm>}
        </Space>}>
        {cur && <div className="flex flex-col gap-5">
          <h3 className="text-lg font-bold">{cur.title}</h3>
          {!k.approval && !cur.locked && (k.statuses?.length ?? 0) > 1 && (
            <div className="flex items-center gap-2"><span className="text-sub">状態の変更:</span>
              <Segmented value={cur.status} options={k.statuses!.filter((x) => !k.action || x !== "完了")} onChange={(v) => call("POST", `/api/docs/${cur.id}/action`, { action: "status", status: v }, { success: "状態を変更しました" })} />
            </div>
          )}
          {cur.locked && <Note>この帳票は{cur.status}のためロックされています (修正不可)。</Note>}
          <DL cols={2} items={[...k.fields.map((f) => [f.label, f.type === "textarea" ? <span key={f.name} className="whitespace-pre-wrap">{labelOf(f, val(cur, f.name))}</span> : labelOf(f, val(cur, f.name))] as [string, React.ReactNode]),
            ...(k.lines?.amount ? [["合計金額", <Money key="m" v={cur.amount} strong />] as [string, React.ReactNode]] : []),
            ["作成者", cur.creator], ["作成日時", ymd(cur.createdAt as string)]]} />
          {k.lines && <LineItems rows={cur.lines} readOnly onChange={() => {}} blank={() => ({})} cols={lineCols} />}
          {cur.approval && <div><div className="mb-3 font-bold">承認ルート ({cur.approval.code})</div><ApprovalRoute applicant={cur.approval.applicant} createdAt={cur.approval.createdAt} steps={cur.approval.steps} /></div>}
        </div>}
      </Drawer>

      <DocEditor k={k} fields={fields} lineCols={lineCols} opts={opts} open={edit !== null} row={edit === "new" ? null : edit} presetVendor={presetVendor}
        onClose={() => setEdit(null)} onSaved={(id) => { setEdit(null); setSel(id); }} />
    </>
  );
}

function DocEditor({ k, fields, lineCols, opts, open, row, presetVendor, onClose, onSaved }: {
  k: DocKind; fields: Field[]; lineCols: LineCol<Record<string, unknown>>[]; opts: Options; open: boolean; row: Row | null; presetVendor?: number; onClose: () => void; onSaved: (id: number) => void;
}) {
  const [form] = Form.useForm();
  const [lines, setLines] = useState<Record<string, unknown>[]>([]);
  const [session, setSession] = useState(0);
  const [initial, setInitial] = useState<Record<string, unknown>>({});
  const { call, loading } = useApi();
  const blank = () => Object.fromEntries((k.lines?.cols ?? []).map((c) => [c.key, c.type === "number" ? 1 : c.type === "money" ? 0 : null]));

  useEffect(() => {
    if (!open) return;
    const v: Record<string, unknown> = row ? { ...row.data, title: row.title, docDate: row.docDate, orderId: row.orderId, vendorId: row.vendorId, amount: row.amount } : { docDate: dayjs().format("YYYY-MM-DD"), ...(presetVendor ? { vendorId: presetVendor } : {}) };
    for (const f of k.fields) if (f.type === "date" && v[f.name]) v[f.name] = dayjs(v[f.name] as string);
    setInitial(v);
    setLines(row ? row.lines : k.lines ? [blank()] : []);
    setSession((n) => n + 1);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  /** 工事を選ぶと件名・注文者・金額・工期を自動入力 (法40条帳簿など) */
  const onValuesChange = (changed: Record<string, unknown>) => {
    if (!("orderId" in changed)) return;
    const o = opts.orders.find((x) => x.value === changed.orderId);
    if (!o) return;
    const has = (n: string) => k.fields.some((f) => f.name === n);
    const patch: Record<string, unknown> = {};
    if (!form.getFieldValue("title")) patch.title = k.key === "law40" ? o.name : `${o.name} ${k.label}`;
    if (has("vendorId") && k.fields.find((f) => f.name === "vendorId")?.type === "customer") patch.vendorId = o.customerId;
    if (k.key === "law40") Object.assign(patch, { amount: o.contractAmount, docDate: o.contractDate ? dayjs(o.contractDate) : undefined, startDate: o.startDate ? dayjs(o.startDate) : undefined, endDate: o.endDate ? dayjs(o.endDate) : undefined });
    form.setFieldsValue(patch);
  };

  const save = async () => {
    const v = await form.validateFields();
    for (const f of k.fields) if (f.type === "date" || f.type === "month") v[f.name] = v[f.name] ? (v[f.name] as dayjs.Dayjs).format(f.type === "date" ? "YYYY-MM-DD" : "YYYY-MM") : null;
    const r = await call<{ id: number }>(row ? "PUT" : "POST", row ? `/api/docs/${row.id}` : "/api/docs", { kind: k.key, values: v, lines }, { success: "保存しました" });
    if (r) onSaved(row ? row.id : r.id);
  };

  return (
    <Modal open={open} title={`${k.label} ${row ? "修正" : "新規作成"}`} width={k.lines ? 1000 : 780} okText="保存" cancelText="キャンセル" confirmLoading={loading} onCancel={onClose} onOk={save} destroyOnHidden>
      <Form key={session} form={form} layout="vertical" className="pt-2" initialValues={initial} onValuesChange={onValuesChange}>
        <FormFields fields={fields} />
      </Form>
      {k.lines && <>
        <LineItems rows={lines} onChange={setLines} blank={blank} cols={lineCols} />
        {k.lines.amount && <div className="mt-3 text-right">合計 <b className="ml-2 text-lg tnum">{yen(docAmount(k, lines))}</b></div>}
      </>}
    </Modal>
  );
}
