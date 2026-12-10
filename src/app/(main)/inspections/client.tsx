"use client";
import { useState } from "react";
import { Button, Card, DatePicker, Form, InputNumber, Input, Modal, Popconfirm, Segmented, Table, Tabs } from "antd";
import dayjs from "dayjs";
import { Money, Note, PageHeader, Progress, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Po = { id: number; code: string; kind: string; title: string; vendor: string | null; btob: boolean | null; orderCode: string | null; orderName: string | null; issueDate: string; amount: number; rate: number; inspected: number; last: string | null };
type Hist = { id: number; code: string; inspectDate: string; inspectMonth: string; rate: number; amount: number; status: string; source: string; paymentId: number | null; poCode: string; title: string; vendor: string | null; orderName: string | null };

export default function InspectionsClient({ pos, history, focus, canCancel }: { pos: Po[]; history: Hist[]; focus?: number; canCancel: boolean }) {
  const { call, loading } = useApi();
  const [mode, setMode] = useState("未完了");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<Po | null>(() => pos.find((p) => p.id === focus) ?? null);
  const [form] = Form.useForm();
  const rate = Form.useWatch("rate", form) as number | undefined;
  const list = pos.filter((p) => (mode === "全て" || p.rate < 100) && (!q || `${p.code}${p.title}${p.vendor}${p.orderName}`.includes(q)));
  const stale = pos.filter((p) => p.rate === 0 && dayjs(p.issueDate).isBefore(dayjs().subtract(30, "day")));

  const open = (p: Po) => { setTarget(p); form.setFieldsValue({ inspectDate: dayjs(), rate: Math.min(100, p.rate + 20) }); };

  return (
    <>
      <PageHeader title="検収入力" sc="SC38" desc="承認済の発注に対して出来高 (累計%) を査定し検収を登録します。BtoB 対応業者は出来高 API で自動取込されます。" />
      {stale.length > 0 && <Note tone="warn">検収漏れの可能性: 発注から30日以上経過し検収が未登録の発注が {stale.length} 件あります。</Note>}
      <Card styles={{ body: { paddingTop: 4 } }}>
        <Tabs items={[
          {
            key: "po", label: "発注別 検収状況", children: (
              <>
                <div className="mb-3 flex flex-wrap gap-2">
                  <Input.Search placeholder="発注No.・件名・業者・工事" allowClear className="!w-[300px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
                  <Segmented value={mode} onChange={(v) => setMode(v as string)} options={["未完了", "全て"]} />
                </div>
                <Table<Po> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 1100 }}
                  rowClassName={(r) => (r.id === focus ? "!bg-pri-50" : "")}
                  columns={[
                    { title: "発注No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
                    { title: "工事", dataIndex: "orderName", ellipsis: true }, { title: "発注先", dataIndex: "vendor", width: 160 }, { title: "件名", dataIndex: "title", width: 190, ellipsis: true },
                    { title: "発注金額", dataIndex: "amount", align: "right", width: 130, render: (v) => <Money v={v} /> },
                    { title: "検収済額", dataIndex: "inspected", align: "right", width: 130, render: (v) => <Money v={v} /> },
                    { title: "出来高", dataIndex: "rate", width: 140, render: (v) => <Progress value={v} /> },
                    { title: "最終検収", dataIndex: "last", width: 100, render: (v) => ymd(v) || <span className="text-warn">未検収</span> },
                    { title: "", key: "a", width: 90, render: (_, r) => <Button size="small" type="primary" disabled={r.rate >= 100} onClick={() => open(r)}>検収</Button> },
                  ]} />
              </>
            ),
          },
          {
            key: "hist", label: "検収履歴", children: (
              <Table<Hist> rowKey="id" size="middle" dataSource={history} pagination={{ pageSize: 15 }} scroll={{ x: 1100 }} columns={[
                { title: "検収No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
                { title: "検収日", dataIndex: "inspectDate", width: 110, render: ymd }, { title: "発注No.", dataIndex: "poCode", width: 130 },
                { title: "工事", dataIndex: "orderName", ellipsis: true }, { title: "業者", dataIndex: "vendor", width: 160 },
                { title: "出来高(累計)", dataIndex: "rate", width: 100, render: (v) => `${v}%` }, { title: "今回検収額", dataIndex: "amount", align: "right", width: 130, render: (v) => <Money v={v} /> },
                { title: "取込", dataIndex: "source", width: 90 }, { title: "状態", key: "s", width: 90, render: (_, r) => <StatusTag s={r.paymentId ? "支払済" : r.status} /> },
                { title: "", key: "a", width: 80, render: (_, r) => canCancel && r.status === "検収済" && !r.paymentId && <Popconfirm title="検収を取消しますか?" onConfirm={() => call("DELETE", `/api/inspections/${r.id}`, undefined, { success: "取消しました" })}><Button size="small" danger>取消</Button></Popconfirm> },
              ]} />
            ),
          },
        ]} />
      </Card>
      <Modal open={!!target} title={`検収入力 — ${target?.code ?? ""}`} onCancel={() => setTarget(null)} okText="検収登録" confirmLoading={loading}
        onOk={async () => { const v = await form.validateFields(); if (await call("POST", "/api/inspections", { poId: target!.id, inspectDate: v.inspectDate.format("YYYY-MM-DD"), rate: v.rate }, { success: "検収を登録しました" })) setTarget(null); }}>
        {target && (
          <Form form={form} layout="vertical">
            <div className="mb-3 rounded-md bg-bg p-3 text-[14px]"><b>{target.title}</b><div className="text-sub">{target.vendor} · 発注金額 {yen(target.amount)} · 前回まで {target.rate}%</div></div>
            <Form.Item name="inspectDate" label="検収日" rules={[{ required: true }]}><DatePicker className="!w-full" /></Form.Item>
            <Form.Item name="rate" label="出来高 (累計 %)" rules={[{ required: true }]}><InputNumber className="!w-full" min={target.rate + 1} max={100} suffix="%" /></Form.Item>
            <div className="text-right">今回検収額 <b className="text-lg tnum">{yen(Math.max(0, Math.round((target.amount * (rate ?? 0)) / 100) - target.inspected))}</b></div>
          </Form>
        )}
      </Modal>
    </>
  );
}
