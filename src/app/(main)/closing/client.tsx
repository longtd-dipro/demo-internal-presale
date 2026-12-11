"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Checkbox, DatePicker, Input, Modal, Popconfirm, Steps, Table, Tag } from "antd";
import { CheckCircleOutlined, LockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd, ymdhm } from "@/lib/format";

type Closing = { id: number; month: string; status: string; invoiceCount: number; amount: number; closer: string | null; closedAt: string; checker: string | null; linkCheckedAt: string | null; linkNote: string | null };
type Inv = { id: number; code: string; title: string; customer: string | null; orderId: number; orderCode: string; issueDate: string; amount: number; status: string; closingId: number | null };
type Warn = { kind: string; orderId: number; orderCode: string; orderName: string; detail: string; amount: number };
type Done = { id: number; code: string; name: string; completedDate: string | null; contractAmount: number };

const ISSUED = ["発行済", "一部入金", "入金済"];

export default function ClosingClient({ month, closings, invoices, warnings, completed, canClose, canCancel }: {
  month: string; closings: Closing[]; invoices: Inv[]; warnings: Warn[]; completed: Done[]; canClose: boolean; canCancel: boolean;
}) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [checked, setChecked] = useState(false);
  const [link, setLink] = useState<Closing | null>(null);
  const [note, setNote] = useState("");
  const cur = closings.find((c) => c.month === month);
  const target = invoices.filter((i) => ISSUED.includes(i.status) && !i.closingId);
  const step = !cur ? 1 : cur.status === "締め済" ? 2 : 3;

  return (
    <>
      <PageHeader title="売上月締" desc="竣工確認 → 月締対象の確認・実行 (発行済請求を売上確定) → 会計連携の結果確認。締め済の月には請求日を置けません。"
        extra={<div className="flex items-center gap-2"><span className="text-sm text-sub">対象月</span>
          <DatePicker picker="month" allowClear={false} value={dayjs(month + "-01")} onChange={(v) => v && router.push(`/closing?month=${v.format("YYYY-MM")}`)} /></div>} />
      <Card><Steps size="small" current={step} items={[{ title: "竣工確認 (技術)" }, { title: "月締対象確認・実行 (業務)" }, { title: "連携結果確認 (業務)" }, { title: "完了" }]} /></Card>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label={`${month} 売上 (発行済・税抜)`} value={yen(invoices.filter((i) => ISSUED.includes(i.status)).reduce((a, i) => a + i.amount, 0))} sub={`${invoices.filter((i) => ISSUED.includes(i.status)).length}件`} />
        <Kpi label="月締対象 (未締め)" value={target.length} unit="件" color="teal" sub={yen(target.reduce((a, i) => a + i.amount, 0))} />
        <Kpi label="確認事項" value={warnings.length} unit="件" color={warnings.length ? "err" : "ok"} sub="未発行・竣工済未請求・未検収" />
        <Kpi label="当月竣工" value={completed.length} unit="件" color="warn" />
      </div>

      {cur ? (
        <Card title={<span>{month} の月締 <StatusTag s={cur.status === "連携確認済" ? "完了" : "確定"} /></span>}
          extra={<div className="flex gap-2">
            {cur.status === "締め済" && canCancel && <Popconfirm title="月締を取消しますか? (対象の請求は未締めに戻ります)" onConfirm={() => call("DELETE", `/api/closing/${cur.id}`, undefined, { success: "月締を取消しました" })}><Button danger>月締取消</Button></Popconfirm>}
            {cur.status === "締め済" && canClose && <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => { setLink(cur); setNote(""); }}>連携結果を確認</Button>}
          </div>}>
          <div className="grid gap-2 text-[14px] md:grid-cols-2">
            <div>売上確定: <b className="tnum">{yen(cur.amount)}</b> ({cur.invoiceCount}件)</div>
            <div>締め実行: {cur.closer} · {ymdhm(cur.closedAt)}</div>
            <div>連携結果: {cur.linkCheckedAt ? <>{cur.checker} · {ymdhm(cur.linkCheckedAt)} {cur.linkNote && <span className="text-sub">({cur.linkNote})</span>}</> : <span className="text-warn">未確認 — Galileopt 側の取込結果を確認してください</span>}</div>
          </div>
        </Card>
      ) : (
        <Card title={`${month} 月締の実行`} extra={canClose && <Popconfirm title={`${month} の売上を確定し、会計へ連携しますか?`} description="以降、この月を請求日とする請求は作成・発行できません" disabled={warnings.length > 0 && !checked}
          onConfirm={() => call("POST", "/api/closing", { month, checked }, { success: "売上月締を実行しました" })}>
          <Button type="primary" icon={<LockOutlined />} loading={loading} disabled={warnings.length > 0 && !checked}>売上月締を実行</Button></Popconfirm>}>
          {warnings.length > 0 ? (
            <div className="flex flex-col gap-3">
              <Note tone="warn">締める前に確認が必要な項目があります。担当者に確認し、問題がなければチェックを入れて実行してください。</Note>
              <Table<Warn> rowKey={(r) => `${r.kind}-${r.orderId}-${r.detail}`} size="small" pagination={false} dataSource={warnings} columns={[
                { title: "区分", dataIndex: "kind", width: 140, render: (v) => <Tag color={v === "未発行の請求" ? "orange" : "red"}>{v}</Tag> },
                { title: "工事", key: "o", render: (_, r) => <Link href={`/orders/${r.orderId}?tab=billing`}>{r.orderCode} {r.orderName}</Link> },
                { title: "内容", dataIndex: "detail", width: 240 }, { title: "金額 (税抜)", dataIndex: "amount", align: "right", width: 150, render: (v) => <Money v={v} /> },
              ]} />
              <Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)}>未検収・未請求を確認済 (今月の売上に含めない理由を確認した)</Checkbox>
            </div>
          ) : <Note>確認事項はありません。月締を実行できます。</Note>}
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[7fr_5fr]">
        <Card title={`${month} の請求 (請求日ベース)`} styles={{ body: { padding: 0 } }}>
          <Table<Inv> rowKey="id" size="middle" dataSource={invoices} pagination={{ pageSize: 12, hideOnSinglePage: true }} locale={{ emptyText: "この月の請求はありません" }} columns={[
            { title: "請求No.", dataIndex: "code", width: 135, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
            { title: "客先 / 件名", key: "t", ellipsis: true, render: (_, r) => <div><div className="font-medium">{r.customer}</div><Link href={`/orders/${r.orderId}?tab=billing`} className="text-xs">{r.title}</Link></div> },
            { title: "請求日", dataIndex: "issueDate", width: 105, render: ymd }, { title: "金額 (税抜)", dataIndex: "amount", align: "right", width: 140, render: (v) => <Money v={v} /> },
            { title: "状態", key: "s", width: 120, render: (_, r) => <span className="flex gap-1"><StatusTag s={r.status} />{r.closingId && <Tag>締め済</Tag>}</span> },
          ]} />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title={`${month} に竣工した工事`} styles={{ body: { padding: 0 } }}>
            <Table<Done> rowKey="id" size="small" pagination={false} dataSource={completed} locale={{ emptyText: "当月の竣工はありません" }} columns={[
              { title: "工事", key: "n", render: (_, r) => <Link href={`/orders/${r.id}`}>{r.code} {r.name}</Link> }, { title: "竣工日", dataIndex: "completedDate", width: 105, render: ymd },
            ]} />
          </Card>
          <Card title="月締の履歴" styles={{ body: { padding: 0 } }}>
            <Table<Closing> rowKey="id" size="small" pagination={{ pageSize: 6, hideOnSinglePage: true }} dataSource={closings} locale={{ emptyText: "まだ月締はありません" }}
              onRow={(r) => ({ onClick: () => router.push(`/closing?month=${r.month}`) })} rowClassName={() => "row-click"} columns={[
                { title: "月", dataIndex: "month", width: 90 }, { title: "件数", dataIndex: "invoiceCount", align: "right", width: 60 }, { title: "売上", dataIndex: "amount", align: "right", render: (v) => <Money v={v} /> },
                { title: "状態", dataIndex: "status", width: 110, render: (v) => <StatusTag s={v === "連携確認済" ? "完了" : "確定"} /> },
              ]} />
          </Card>
        </div>
      </div>

      <Modal open={!!link} title={`連携結果の確認 — ${link?.month ?? ""}`} okText="確認済にする" confirmLoading={loading} onCancel={() => setLink(null)}
        onOk={async () => { if (await call("PATCH", `/api/closing/${link!.id}`, { note }, { success: "連携結果を確認しました" })) setLink(null); }}>
        <p className="mb-2 text-sm text-sub">Galileopt (会計) 側で売上仕訳 {link?.invoiceCount}件・{yen(link?.amount ?? 0)} が取り込まれたことを確認してください。</p>
        <Input.TextArea rows={3} placeholder="確認内容・メモ (例: 仕訳伝票No. 2612-0031〜0040 取込済)" value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </>
  );
}
