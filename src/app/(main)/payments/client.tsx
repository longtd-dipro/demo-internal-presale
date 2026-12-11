"use client";
import { useMemo, useState } from "react";
import { Button, Card, DatePicker, Popconfirm, Table, Tag } from "antd";
import FormModal from "@/components/FormModal";
import { DownloadOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Unpaid = { vendorId: number; vendor: string; payMethod: string | null; payDay: string | null; month: string; count: number; amount: number };
type Pay = { id: number; batchCode: string; vendor: string; bank: string; accountNo: string | null; payDate: string; amount: number; fee: number; method: string; status: string; bankResult: string | null; paidAt: string | null };

export default function PaymentsClient({ unpaid, payments, role }: { unpaid: Unpaid[]; payments: Pay[]; role: string }) {
  const { call, loading } = useApi();
  const [month, setMonth] = useState(dayjs().subtract(1, "month"));
  const [paid, setPaid] = useState<{ code: string; payDate: string } | null>(null);
  const canConfirm = ["admin", "ga_mgr", "ops"].includes(role);
  const target = unpaid.filter((u) => u.month <= month.format("YYYY-MM"));
  const batches = useMemo(() => {
    const m = new Map<string, Pay[]>();
    payments.forEach((p) => m.set(p.batchCode, [...(m.get(p.batchCode) ?? []), p]));
    return [...m.entries()];
  }, [payments]);

  return (
    <>
      <PageHeader title="支払データ作成" sc="SC42" desc="検収済・未払の検収を取引先ごとに集計し支払データを作成 → 確定 → 全銀フォーマットで FBANK へ送信" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="未払検収 (税抜)" value={yen(unpaid.reduce((a, u) => a + u.amount, 0))} sub={`${unpaid.reduce((a, u) => a + u.count, 0)}件`} color="warn" />
        <Kpi label="今回対象 (税抜)" value={yen(target.reduce((a, u) => a + u.amount, 0))} sub={`${month.format("YYYY/MM")}締め以前`} />
        <Kpi label="支払予定 (未送信)" value={yen(payments.filter((p) => !["送信済", "支払済"].includes(p.status)).reduce((a, p) => a + p.amount, 0))} color="teal" />
        <Kpi label="送信済 (銀行結果待ち)" value={payments.filter((p) => p.status === "送信済").length} unit="件" color="warn" sub={`支払済 ${payments.filter((p) => p.status === "支払済").length}件`} />
      </div>
      <Card title="1. 未払検収 (買掛金)" extra={<div className="flex items-center gap-2">
        <span className="text-sm text-sub">検収締め月</span><DatePicker picker="month" value={month} onChange={(v) => v && setMonth(v)} allowClear={false} />
        <Button type="primary" icon={<ThunderboltOutlined />} loading={loading} disabled={!target.length} onClick={() => call("POST", "/api/payments/generate", { month: month.format("YYYY-MM") }, { success: "支払データを作成しました" })}>支払データ作成</Button>
      </div>} styles={{ body: { padding: 0 } }}>
        <Table<Unpaid> rowKey={(r) => `${r.vendorId}-${r.month}`} size="middle" dataSource={unpaid} pagination={false} locale={{ emptyText: "未払の検収はありません" }}
          rowClassName={(r) => (r.month <= month.format("YYYY-MM") ? "" : "opacity-50")} columns={[
            { title: "検収月", dataIndex: "month", width: 100 }, { title: "取引先", dataIndex: "vendor" }, { title: "支払条件", key: "c", width: 160, render: (_, r) => `${r.payDay} ${r.payMethod}` },
            { title: "件数", dataIndex: "count", width: 80, align: "right" }, { title: "検収額 (税抜)", dataIndex: "amount", align: "right", width: 150, render: (v) => <Money v={v} /> },
            { title: "支払額 (税込)", key: "t", align: "right", width: 150, render: (_, r) => <Money v={r.amount + Math.floor(r.amount * 0.1)} /> },
          ]} />
      </Card>
      <Card title="2. 支払データ (バッチ)" styles={{ body: { padding: 0 } }}>
        {batches.length === 0 && <div className="p-8 text-center text-mute">支払データはまだありません</div>}
        {batches.map(([code, rows]) => {
          const st = rows[0].status;
          return (
            <div key={code} className="border-b border-line2 last:border-0">
              <div className="flex flex-wrap items-center gap-3 bg-[#FCFDFE] px-4 py-2.5">
                <b className="font-mono">{code}</b><StatusTag s={st} /><span className="text-sm text-sub">支払日 {ymd(rows[0].payDate)} · {rows.length}件 · 合計 <b className="text-ink tnum">{yen(rows.reduce((a, r) => a + r.amount, 0))}</b></span>
                <div className="ml-auto flex gap-2">
                  {st === "予定" && canConfirm && <>
                    <Popconfirm title="支払データを取消し、検収を未払に戻しますか?" onConfirm={() => call("POST", "/api/payments/confirm", { batchCode: code, action: "cancel" }, { success: "取消しました" })}><Button size="small" danger>取消</Button></Popconfirm>
                    <Button size="small" type="primary" loading={loading} onClick={() => call("POST", "/api/payments/confirm", { batchCode: code, action: "confirm" }, { success: "確定しました" })}>確定</Button>
                  </>}
                  {st === "送信済" && canConfirm && <Button size="small" type="primary" onClick={() => setPaid({ code, payDate: rows[0].payDate })}>銀行結果を確認 → 支払済</Button>}
                  {st === "支払済" && <span className="text-sm text-sub">銀行結果: {rows[0].bankResult} ({ymd(rows[0].paidAt)})</span>}
                  {st === "確定" && canConfirm && <Button size="small" type="primary" icon={<DownloadOutlined />} href={`/api/payments/export?batch=${code}`} onClick={() => setTimeout(() => location.reload(), 1200)}>全銀データ出力 (FBANK)</Button>}
                </div>
              </div>
              <Table<Pay> rowKey="id" size="small" dataSource={rows} pagination={false} columns={[
                { title: "取引先", dataIndex: "vendor" }, { title: "振込先", key: "b", render: (_, r) => <span className="text-sm text-sub">{r.bank} {r.accountNo}</span> },
                { title: "方法", dataIndex: "method", width: 90, render: (v) => <Tag>{v}</Tag> }, { title: "支払日", dataIndex: "payDate", width: 110, render: ymd },
                { title: "手数料", dataIndex: "fee", align: "right", width: 90, render: (v) => yen(v) }, { title: "支払額 (税込)", dataIndex: "amount", align: "right", width: 150, render: (v) => <Money v={v} /> },
              ]} />
            </div>
          );
        })}
      </Card>
      <FormModal open={!!paid} title={`銀行結果の確認 — ${paid?.code ?? ""}`} loading={loading} onCancel={() => setPaid(null)} initial={{ paidAt: paid?.payDate, bankResult: "全件 振込完了 (不能なし)" }}
        fields={[{ name: "paidAt", label: "支払日 (振込日)", type: "date", required: true }, { name: "bankResult", label: "銀行の振込結果 (確認記録)", type: "textarea", required: true, span: 24 }]}
        onSubmit={async (v) => { if (await call("POST", "/api/payments/confirm", { batchCode: paid!.code, action: "paid", ...v }, { success: "支払済にしました" })) setPaid(null); }} />
      <Note>支払データの対象は「検収済かつ請求書照合済」の検収のみです。</Note>
      <Note>でんさい払いの取引先は全銀データに含まれず、Biz STATION (でんさい) で別途処理します。プロトタイプでは全銀データを UTF-8 で出力します (本番は Shift_JIS)。</Note>
    </>
  );
}
