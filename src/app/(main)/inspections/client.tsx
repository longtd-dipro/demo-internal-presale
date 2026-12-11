"use client";
import { useState } from "react";
import { Button, Card, DatePicker, Form, InputNumber, Input, Modal, Popconfirm, Segmented, Table, Tabs } from "antd";
import dayjs from "dayjs";
import { Money, Note, PageHeader, Progress, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Po = { id: number; code: string; kind: string; title: string; vendor: string | null; btob: boolean | null; orderCode: string | null; orderName: string | null; issueDate: string; amount: number; rate: number; inspected: number; last: string | null };
type Hist = { id: number; code: string; inspectDate: string; inspectMonth: string; rate: number; amount: number; status: string; source: string; paymentId: number | null; poCode: string; title: string; vendor: string | null; orderName: string | null;
  vendorInvoiceAmount: number | null; matchStatus: string; matchNote: string | null };

export default function InspectionsClient({ pos, history, focus, canCancel, canMatch, poItems }: { pos: Po[]; history: Hist[]; focus?: number; canCancel: boolean; canMatch: boolean; poItems: { poId: number; name: string; qty: number; unit: string | null; unitPrice: number }[] }) {
  const { call, loading } = useApi();
  const [matching, setMatching] = useState<Hist | null>(null);
  const [mAmount, setMAmount] = useState<number | null>(null);
  const [mNote, setMNote] = useState("");
  const [hMode, setHMode] = useState(canMatch ? "未照合" : "全て");
  const unmatched = history.filter((h) => h.status === "検収済" && !h.paymentId && h.matchStatus !== "照合済");
  const [mode, setMode] = useState("未完了");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<Po | null>(() => pos.find((p) => p.id === focus) ?? null);
  const [form] = Form.useForm();
  const rate = Form.useWatch("rate", form) as number | undefined;
  const amountIn = Form.useWatch("amount", form) as number | undefined;
  const [inMode, setMode2] = useState<"rate" | "qty" | "amount">("rate");
  const [qtys, setQtys] = useState<Record<number, number>>({});
  const lines = target ? poItems.filter((i) => i.poId === target.id) : [];
  const qtyAmount = lines.reduce((a, l, i) => a + Math.round((qtys[i] ?? 0) * l.unitPrice), 0);
  const thisAmount = !target ? 0 : inMode === "rate" ? Math.max(0, Math.round((target.amount * (rate ?? 0)) / 100) - target.inspected) : inMode === "qty" ? qtyAmount : amountIn ?? 0;
  const list = pos.filter((p) => (mode === "全て" || p.rate < 100) && (!q || `${p.code}${p.title}${p.vendor}${p.orderName}`.includes(q)));
  const stale = pos.filter((p) => p.rate === 0 && dayjs(p.issueDate).isBefore(dayjs().subtract(30, "day")));

  const open = (p: Po) => { setTarget(p); form.setFieldsValue({ inspectDate: dayjs(), rate: Math.min(100, p.rate + 20) }); };

  return (
    <>
      <PageHeader title="検収入力" sc="SC38" desc="承認済の発注に対して出来高 (累計%) を査定し検収を登録します。BtoB 対応業者は出来高 API で自動取込されます。" />
      {unmatched.length > 0 && <Note tone="warn">請求書照合が済んでいない検収が {unmatched.length} 件あります ({yen(unmatched.reduce((a, h) => a + h.amount, 0))})。照合済になるまで支払データの対象になりません。</Note>}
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
            key: "hist", label: <span>検収履歴・請求書照合 {unmatched.length > 0 && <span className="text-warn">({unmatched.length})</span>}</span>, children: (
              <>
              <div className="mb-3"><Segmented value={hMode} onChange={(v) => setHMode(v as string)} options={["未照合", "全て"]} /></div>
              <Table<Hist> rowKey="id" size="middle" dataSource={hMode === "全て" ? history : unmatched} pagination={{ pageSize: 15 }} scroll={{ x: 1300 }} columns={[
                { title: "検収No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
                { title: "検収日", dataIndex: "inspectDate", width: 110, render: ymd }, { title: "発注No.", dataIndex: "poCode", width: 130 },
                { title: "工事", dataIndex: "orderName", ellipsis: true }, { title: "業者", dataIndex: "vendor", width: 160 },
                { title: "出来高(累計)", dataIndex: "rate", width: 100, render: (v) => `${v}%` }, { title: "今回検収額", dataIndex: "amount", align: "right", width: 130, render: (v) => <Money v={v} /> },
                { title: "仕入先請求額", dataIndex: "vendorInvoiceAmount", align: "right", width: 130, render: (v, r) => v == null ? <span className="text-mute">—</span> : <span className={v !== r.amount ? "text-err" : ""}><Money v={v} /></span> },
                { title: "照合", dataIndex: "matchStatus", width: 90, render: (v, r) => <span title={r.matchNote ?? ""}><StatusTag s={v} /></span> },
                { title: "取込", dataIndex: "source", width: 90 }, { title: "状態", key: "s", width: 90, render: (_, r) => <StatusTag s={r.paymentId ? "支払済" : r.status} /> },
                { title: "", key: "a", width: 140, render: (_, r) => r.status === "検収済" && !r.paymentId && <div className="flex gap-1">
                  {canMatch && <Button size="small" type={r.matchStatus === "照合済" ? "default" : "primary"} onClick={() => { setMatching(r); setMAmount(r.vendorInvoiceAmount ?? r.amount); setMNote(r.matchNote ?? ""); }}>照合</Button>}
                  {canCancel && <Popconfirm title="検収を取消しますか?" onConfirm={() => call("DELETE", `/api/inspections/${r.id}`, undefined, { success: "取消しました" })}><Button size="small" danger>取消</Button></Popconfirm>}
                </div> },
              ]} />
              </>
            ),
          },
        ]} />
      </Card>
      <Modal open={!!matching} title={`請求書照合 — ${matching?.code ?? ""}`} okText="照合結果を保存" confirmLoading={loading} onCancel={() => setMatching(null)}
        okButtonProps={{ disabled: mAmount == null || (mAmount !== matching?.amount && !mNote.trim()) }}
        onOk={async () => { if (await call("POST", `/api/inspections/${matching!.id}/match`, { vendorInvoiceAmount: mAmount, note: mNote }, { success: mAmount === matching!.amount ? "照合済にしました (支払対象)" : "差異ありで記録しました" })) setMatching(null); }}>
        {matching && <div className="flex flex-col gap-3">
          <div className="rounded-md bg-bg p-3 text-[14px]"><b>{matching.title}</b><div className="text-sub">{matching.vendor} · {matching.poCode} · 出来高 {matching.rate}% · 今回検収額 <b className="tnum text-ink">{yen(matching.amount)}</b></div></div>
          <div><div className="mb-1 text-sm">仕入先請求額 (税抜)</div><InputNumber className="!w-full" min={0} prefix="¥" value={mAmount} onChange={(v) => setMAmount(v == null ? null : Number(v))} formatter={(x) => `${x}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} parser={(x) => Number((x ?? "").replace(/[^\d]/g, ""))} /></div>
          {mAmount != null && <Note tone={mAmount === matching.amount ? "info" : "warn"}>{mAmount === matching.amount ? "検収額と一致しています → 照合済 (支払データの対象)" : `差額 ${yen(mAmount - matching.amount)} → 差異あり。理由と対応 (再検収・請求書の再発行依頼など) を記録してください`}</Note>}
          <Input.TextArea rows={2} placeholder="差異の理由・対応" value={mNote} onChange={(e) => setMNote(e.target.value)} />
        </div>}
      </Modal>
      <Modal open={!!target} title={`検収入力 — ${target?.code ?? ""}`} onCancel={() => setTarget(null)} okText="検収登録" confirmLoading={loading}
        onOk={async () => { const v = await form.validateFields(); const payload = inMode === "rate" ? { rate: v.rate } : { amount: thisAmount }; if (await call("POST", "/api/inspections", { poId: target!.id, inspectDate: v.inspectDate.format("YYYY-MM-DD"), ...payload }, { success: "検収を登録しました" })) { setTarget(null); setQtys({}); } }}>
        {target && (
          <Form form={form} layout="vertical">
            <div className="mb-3 rounded-md bg-bg p-3 text-[14px]"><b>{target.title}</b><div className="text-sub">{target.vendor} · 発注金額 {yen(target.amount)} · 前回まで {target.rate}%</div></div>
            <Form.Item name="inspectDate" label="検収日" rules={[{ required: true }]}><DatePicker className="!w-full" /></Form.Item>
            <Form.Item label="検収金額の入力方法"><Segmented value={inMode} onChange={(v) => setMode2(v as "rate")} options={[{ label: "出来高率", value: "rate" }, { label: "数量", value: "qty" }, { label: "査定額", value: "amount" }]} /></Form.Item>
            {inMode === "rate" && <Form.Item name="rate" label="出来高 (累計 %)" rules={[{ required: true }]}><InputNumber className="!w-full" min={target.rate + 1} max={100} suffix="%" /></Form.Item>}
            {inMode === "qty" && <Table size="small" rowKey="name" pagination={false} dataSource={lines.map((l, i) => ({ ...l, i }))} className="mb-3" columns={[
              { title: "品名", dataIndex: "name" }, { title: "発注数量", dataIndex: "qty", align: "right", width: 90 }, { title: "単価", dataIndex: "unitPrice", align: "right", width: 120, render: (v) => yen(v) },
              { title: "今回数量", key: "q", width: 110, render: (_, r) => <InputNumber size="small" min={0} max={r.qty} step={0.1} value={qtys[r.i]} onChange={(x) => setQtys({ ...qtys, [r.i]: Number(x ?? 0) })} /> },
            ]} />}
            {inMode === "amount" && <Form.Item name="amount" label="査定額 (今回検収額・税抜)" rules={[{ required: true }]} extra={`検収残 ${yen(target.amount - target.inspected)}`}><InputNumber className="!w-full" min={1} max={target.amount - target.inspected} prefix="¥" formatter={(x) => `${x}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} /></Form.Item>}
            <div className="text-right">今回検収額 <b className="text-lg tnum">{yen(thisAmount)}</b><div className="text-xs text-mute">アズビル代金の消費税の誤差は 支払伝票/振替伝票 で調整します</div></div>
          </Form>
        )}
      </Modal>
    </>
  );
}
