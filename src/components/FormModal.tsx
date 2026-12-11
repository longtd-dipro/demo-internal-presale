"use client";
import { Col, DatePicker, Form, Input, InputNumber, Modal, Row, Select, Switch } from "antd";
import dayjs from "dayjs";
import { useEffect, useState } from "react";

export type Field = {
  name: string;
  label: string;
  type?: "text" | "number" | "money" | "date" | "month" | "select" | "textarea" | "switch" | "password";
  options?: { label: string; value: string | number }[] | string[];
  required?: boolean;
  span?: number; // 24分割
  placeholder?: string;
  disabled?: boolean;
  extra?: string;
};

const toForm = (fields: Field[], v: Record<string, unknown> = {}) => {
  const o: Record<string, unknown> = { ...v };
  for (const f of fields) {
    if ((f.type === "date" || f.type === "month") && v[f.name]) o[f.name] = dayjs(v[f.name] as string);
    if ((f.type === "number" || f.type === "money") && v[f.name] != null) o[f.name] = Number(v[f.name]);
  }
  return o;
};
const fromForm = (fields: Field[], v: Record<string, unknown>) => {
  const o: Record<string, unknown> = { ...v };
  for (const f of fields) {
    if (f.type === "date") o[f.name] = v[f.name] ? (v[f.name] as dayjs.Dayjs).format("YYYY-MM-DD") : null;
    if (f.type === "month") o[f.name] = v[f.name] ? (v[f.name] as dayjs.Dayjs).format("YYYY-MM") : null;
    if (v[f.name] === undefined) o[f.name] = f.type === "switch" ? false : null;
  }
  return o;
};

/**
 * Form.Item が注入する value / onChange / id などを必ず入力部品へ渡すこと
 * (渡さないとフォームに値が入らない)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FieldInput({ f, ...rest }: { f: Field } & Record<string, any>) {
  const opts = f.options?.map((o) => (typeof o === "string" ? { label: o, value: o } : o));
  const p = { ...rest, disabled: f.disabled || rest.disabled };
  switch (f.type) {
    case "number": return <InputNumber className="!w-full" {...p} />;
    case "money": return <InputNumber className="!w-full" prefix="¥" min={0} step={1000} {...p} formatter={(v) => `${v ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} parser={(v) => Number((v ?? "").replace(/[^\d-]/g, "")) as unknown as 0} />;
    case "date": return <DatePicker className="!w-full" format="YYYY/MM/DD" {...p} />;
    case "month": return <DatePicker picker="month" className="!w-full" format="YYYY/MM" {...p} />;
    case "select": return <Select options={opts} showSearch={{ optionFilterProp: "label" }} allowClear placeholder={f.placeholder} {...p} />;
    case "textarea": return <Input.TextArea rows={3} placeholder={f.placeholder} {...p} />;
    case "switch": return <Switch {...p} />;
    case "password": return <Input.Password {...p} />;
    default: return <Input placeholder={f.placeholder} {...p} />;
  }
}

export function FormFields({ fields }: { fields: Field[] }) {
  return (
    <Row gutter={16}>
      {fields.map((f) => (
        <Col key={f.name} span={f.span ?? 12}>
          <Form.Item name={f.name} label={f.label} extra={f.extra} valuePropName={f.type === "switch" ? "checked" : "value"} rules={f.required ? [{ required: true, message: `${f.label}を入力してください` }] : undefined}>
            <FieldInput f={f} />
          </Form.Item>
        </Col>
      ))}
    </Row>
  );
}

/** 汎用 登録/編集モーダル */
export default function FormModal({ open, title, fields, initial, onCancel, onSubmit, width = 760, loading, children, onValuesChange }: {
  open: boolean; title: string; fields: Field[]; initial?: Record<string, unknown>; onCancel: () => void;
  onSubmit: (v: Record<string, unknown>) => Promise<unknown> | void; width?: number; loading?: boolean; children?: React.ReactNode;
  /** 入力連動 (自動入力など) */
  onValuesChange?: (changed: Record<string, unknown>, setValues: (v: Record<string, unknown>) => void) => void;
}) {
  const [form] = Form.useForm();
  // 開くたびにフォームを作り直し、初期値は initialValues で渡す
  // (setFieldsValue だとモーダル内のフォームがまだ接続されておらず値が失われる/再描画で入力が消えるため)
  const [session, setSession] = useState(0);
  const [values, setValues] = useState<Record<string, unknown>>({});
  useEffect(() => {
    if (open) { setValues(toForm(fields, initial)); setSession((n) => n + 1); }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal open={open} title={title} width={width} onCancel={onCancel} okText="保存" cancelText="キャンセル" confirmLoading={loading} destroyOnHidden
      onOk={async () => { const v = await form.validateFields(); await onSubmit(fromForm(fields, v)); }}>
      <Form key={session} form={form} layout="vertical" requiredMark className="pt-2" initialValues={values} onValuesChange={(c) => onValuesChange?.(c, (v) => form.setFieldsValue(v))}>
        <FormFields fields={fields} />
        {children}
      </Form>
    </Modal>
  );
}
