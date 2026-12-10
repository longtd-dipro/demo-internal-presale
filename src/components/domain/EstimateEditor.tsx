"use client";
import { useEffect, useState } from "react";
import { Col, DatePicker, Form, Input, Modal, Row, Select, Switch } from "antd";
import dayjs from "dayjs";
import LineItems from "@/components/LineItems";
import { useApi } from "@/components/useApi";
import { pct, yen } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

export type EstLine = { name: string; spec: string | null; qty: number; unit: string | null; listPrice: number; netPrice: number; costPrice: number };
export type EstInit = { id?: number; dealId?: number | null; title?: string; issueDate?: string; validUntil?: string | null; submitTo?: string | null; attention?: string | null; note?: string | null; isValid?: boolean; items?: EstLine[] };

const blank = (): EstLine => ({ name: "", spec: null, qty: 1, unit: "式", listPrice: 0, netPrice: 0, costPrice: 0 });

/** 見積作成/修正 (SC12) */
export default function EstimateEditor({ open, init, opts, onClose, onSaved }: { open: boolean; init: EstInit; opts: Options; onClose: () => void; onSaved?: (id: number) => void }) {
  const [form] = Form.useForm();
  const [items, setItems] = useState<EstLine[]>([]);
  const { call, loading } = useApi();
  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({ isValid: true, attention: "ご担当者様", ...init, issueDate: dayjs(init.issueDate), validUntil: init.validUntil ? dayjs(init.validUntil) : dayjs().add(3, "month") });
    setItems(init.items?.length ? init.items : [blank()]);
  }, [open, init, form]);
  const sum = (k: "listPrice" | "netPrice" | "costPrice") => Math.round(items.reduce((a, x) => a + x[k] * x.qty, 0));
  return (
    <Modal open={open} title={init.id ? "見積の修正" : "見積作成"} width={1100} okText="保存 (下書き)" confirmLoading={loading} onCancel={onClose} destroyOnHidden
      onOk={async () => {
        const v = await form.validateFields();
        const body = { ...v, issueDate: v.issueDate.format("YYYY-MM-DD"), validUntil: v.validUntil?.format("YYYY-MM-DD") ?? null, items };
        const r = await call<{ id: number }>(init.id ? "PUT" : "POST", init.id ? `/api/estimates/${init.id}` : "/api/estimates", body, { success: "見積を保存しました" });
        if (r) { onClose(); onSaved?.(r.id); }
      }}>
      <Form form={form} layout="vertical" className="pt-2">
        <Row gutter={16}>
          <Col span={12}><Form.Item name="dealId" label="商談"><Select allowClear showSearch={{ optionFilterProp: "label" }} options={opts.deals} /></Form.Item></Col>
          <Col span={12}><Form.Item name="title" label="現場名 (件名)" rules={[{ required: true }]}><Input /></Form.Item></Col>
          <Col span={8}><Form.Item name="submitTo" label="提出先"><Input /></Form.Item></Col>
          <Col span={4}><Form.Item name="attention" label="宛名"><Input /></Form.Item></Col>
          <Col span={4}><Form.Item name="issueDate" label="見積作成日" rules={[{ required: true }]}><DatePicker className="!w-full" /></Form.Item></Col>
          <Col span={4}><Form.Item name="validUntil" label="有効期限"><DatePicker className="!w-full" /></Form.Item></Col>
          <Col span={4}><Form.Item name="isValid" label="有効見積" valuePropName="checked"><Switch /></Form.Item></Col>
        </Row>
      </Form>
      <LineItems<EstLine> rows={items} onChange={setItems} blank={blank} cols={[
        { key: "name", title: "名称", width: 200 }, { key: "spec", title: "仕様・型番", width: 160 }, { key: "qty", title: "数量", type: "number", width: 80 },
        { key: "unit", title: "単位", type: "select", options: opts.units, width: 80 }, { key: "listPrice", title: "定価単価", type: "money", width: 130 },
        { key: "netPrice", title: "仕切単価", type: "money", width: 130 }, { key: "costPrice", title: "原価単価", type: "money", width: 130 },
        { key: "amount" as keyof EstLine & string, title: "仕切金額", computed: (r) => Math.round(r.netPrice * r.qty), width: 130 },
      ]} />
      <div className="mt-3 flex justify-end gap-6 text-[14px]">
        <span>定価 <b className="tnum">{yen(sum("listPrice"))}</b></span><span>仕切 <b className="text-lg tnum">{yen(sum("netPrice"))}</b></span>
        <span>原価 <b className="tnum">{yen(sum("costPrice"))}</b></span><span>粗利率 <b>{sum("netPrice") ? pct(1 - sum("costPrice") / sum("netPrice")) : "—"}</b></span>
      </div>
    </Modal>
  );
}
