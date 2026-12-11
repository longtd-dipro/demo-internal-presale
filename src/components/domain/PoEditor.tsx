"use client";
import { useEffect, useMemo, useState } from "react";
import { Alert, Col, DatePicker, Form, Input, Modal, Row, Select } from "antd";
import dayjs from "dayjs";
import LineItems from "@/components/LineItems";
import { useApi } from "@/components/useApi";
import { yen } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

export type PoLine = { name: string; spec: string | null; qty: number; unit: string | null; unitPrice: number };
export type PoInit = { id?: number; orderId?: number; vendorId?: number; kind?: string; costItem?: string; title?: string; issueDate?: string; deliveryDate?: string | null; specialNote?: string | null; items?: PoLine[] };

const KIND_COST: Record<string, string> = { 工事発注: "外注費", 機器発注: "材料費", アズビル発注: "機器費(アズビル)" };
const NOTE_TMPL: Record<string, string> = {
  工事発注: "1. 安全書類は着工7日前までに提出のこと。\n2. 作業日報を毎日提出のこと。\n3. 本工事は建設業法第19条に基づく書面契約とする。",
  機器発注: "納品時に納品書・検査成績書を添付のこと。",
  アズビル発注: "WebEDI にて手配。JOB番号を必ず記載のこと。",
};

/** 発注入力 (工事発注 SC16 / 機器発注 SC17 / アズビル発注 SC18) */
export default function PoEditor({ open, onClose, init, opts }: { open: boolean; onClose: () => void; init: PoInit; opts: Options }) {
  const [form] = Form.useForm();
  const [items, setItems] = useState<PoLine[]>([]);
  const [warn, setWarn] = useState<string | null>(null);
  const { call, loading } = useApi();
  const kind = Form.useWatch("kind", form) as string | undefined;

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({ ...init, kind: init.kind ?? "工事発注", costItem: init.costItem ?? KIND_COST[init.kind ?? "工事発注"], issueDate: dayjs(init.issueDate), deliveryDate: init.deliveryDate ? dayjs(init.deliveryDate) : null, specialNote: init.specialNote ?? NOTE_TMPL[init.kind ?? "工事発注"] });
    setItems(init.items?.length ? init.items : [{ name: "", spec: null, qty: 1, unit: "式", unitPrice: 0 }]);
    setWarn(null);
  }, [open, init, form]);

  const vendors = useMemo(() => opts.suppliers.filter((v) => (kind === "アズビル発注" ? v.label.includes("アズビル") : true)).map((v) => ({ value: v.value, label: `${v.label}${v.btob ? " (BtoB)" : ""}` })), [opts, kind]);
  const total = items.reduce((a, x) => a + Math.round(x.qty * x.unitPrice), 0);

  const save = async () => {
    const v = await form.validateFields();
    const payload = { ...v, issueDate: v.issueDate.format("YYYY-MM-DD"), deliveryDate: v.deliveryDate?.format("YYYY-MM-DD") ?? null, items };
    const r = await call<{ budgetCheck?: { over: boolean; remain: number } }>(init.id ? "PUT" : "POST", init.id ? `/api/purchase-orders/${init.id}` : "/api/purchase-orders", payload, { success: "発注伝票を保存しました" });
    if (!r) return;
    if (r.budgetCheck?.over) { setWarn(`実行予算(${v.costItem})を ${yen(-r.budgetCheck.remain)} 超過しています。承認時に確認されます。`); return; }
    onClose();
  };

  return (
    <Modal open={open} onCancel={onClose} onOk={warn ? onClose : save} okText={warn ? "閉じる" : "保存 (下書き)"} confirmLoading={loading} width={1000} title={init.id ? "発注伝票の修正" : "発注入力"} destroyOnHidden>
      <Form form={form} layout="vertical" className="pt-2" onValuesChange={(c) => { if (c.kind) form.setFieldsValue({ costItem: KIND_COST[c.kind], specialNote: NOTE_TMPL[c.kind] }); }}>
        <Row gutter={16}>
          <Col span={12}><Form.Item name="orderId" label="工事 (受注)" rules={[{ required: true }]}><Select showSearch={{ optionFilterProp: "label" }} options={opts.openOrders} disabled={!!init.orderId && !init.id} /></Form.Item></Col>
          <Col span={6}><Form.Item name="kind" label="発注種別" rules={[{ required: true }]}><Select options={["工事発注", "機器発注", "アズビル発注"].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
          <Col span={6}><Form.Item name="costItem" label="費目" rules={[{ required: true }]}><Select options={opts.costItems} /></Form.Item></Col>
          <Col span={12}><Form.Item name="vendorId" label="発注先" rules={[{ required: true }]} extra="本登録済みの取引先のみ選択できます"><Select showSearch={{ optionFilterProp: "label" }} options={vendors} /></Form.Item></Col>
          <Col span={12}><Form.Item name="title" label="件名" rules={[{ required: true }]}><Input /></Form.Item></Col>
          <Col span={6}><Form.Item name="issueDate" label="発注日" rules={[{ required: true }]}><DatePicker className="!w-full" /></Form.Item></Col>
          <Col span={6}><Form.Item name="deliveryDate" label="納期"><DatePicker className="!w-full" /></Form.Item></Col>
          <Col span={12}><Form.Item name="specialNote" label="特記事項 (テンプレート)"><Input.TextArea rows={2} /></Form.Item></Col>
        </Row>
      </Form>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm text-sub">テンプレート:</span>
        <Select className="w-[320px]" placeholder="発注項目テンプレートから明細を入力" allowClear options={opts.templates.filter((t) => !kind || String(t.extra?.kind ?? "") === kind || !t.extra?.kind)}
          onChange={(id) => { const t = opts.templates.find((x) => x.value === id); if (!t) return; try { const lines = JSON.parse(String(t.extra.lines ?? "[]")) as PoLine[]; if (lines.length) setItems(lines.map((l) => ({ name: l.name, spec: l.spec ?? null, qty: Number(l.qty) || 1, unit: l.unit ?? "式", unitPrice: Number(l.unitPrice) || 0 }))); } catch { /* noop */ } }} />
      </div>
      <LineItems<PoLine> rows={items} onChange={setItems} blank={() => ({ name: "", spec: null, qty: 1, unit: "式", unitPrice: 0 })}
        cols={[
          { key: "name", title: "品名・作業内容", width: 240 }, { key: "spec", title: "仕様・型番", width: 180 }, { key: "qty", title: "数量", type: "number", width: 90 },
          { key: "unit", title: "単位", type: "select", options: opts.units, width: 90 }, { key: "unitPrice", title: "単価", type: "money", width: 140 },
          { key: "amount" as keyof PoLine & string, title: "金額", computed: (r) => Math.round(r.qty * r.unitPrice), width: 140 },
        ]} />
      <div className="mt-3 text-right text-[15px]">発注金額 (税抜) <b className="ml-2 text-lg tnum">{yen(total)}</b><span className="ml-3 text-sub">消費税 {yen(Math.floor(total * 0.1))}</span></div>
      {warn && <Alert className="!mt-3" type="warning" showIcon title={warn} />}
    </Modal>
  );
}
