"use client";
import { useState } from "react";
import { Button, Card, DatePicker, Result, Steps, Table } from "antd";
import { SearchOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { batchDef } from "@/lib/batches";
import { yen } from "@/lib/format";

export default function BatchClient({ k }: { k: string }) {
  const def = batchDef(k)!;
  const { call, loading } = useApi();
  const [month, setMonth] = useState(dayjs());
  const [step, setStep] = useState(0);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [result, setResult] = useState<{ count: number; total: number } | null>(null);
  const extract = async () => {
    const r = await call<{ rows: Record<string, unknown>[] }>("GET", `/api/batch/${k}?month=${month.format("YYYY-MM")}`, undefined, { refresh: false });
    if (r) { setRows(r.rows); setStep(1); setResult(null); }
  };
  const exec = async () => {
    const r = await call<{ count: number; total: number }>("POST", `/api/batch/${k}`, { month: month.format("YYYY-MM") }, { refresh: false });
    if (r) { setResult(r); setStep(3); }
  };
  return (
    <>
      <PageHeader title={def.label} sc={def.sc.length ? `SC${def.sc.join("・")}` : undefined} desc={def.desc} />
      <Card><Steps current={step} items={[{ title: "1. 条件" }, { title: "2. 内容の確認" }, { title: "3. 実行" }, { title: "4. 結果" }]} /></Card>
      <Card title="1. 条件">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sub">対象月</span>
          <DatePicker picker="month" value={month} allowClear={false} onChange={(v) => { if (v) { setMonth(v); setStep(0); } }} />
          <Button type="primary" icon={<SearchOutlined />} loading={loading} onClick={extract}>抽出する</Button>
        </div>
      </Card>
      {step >= 1 && (
        <Card title={`2. 内容の確認 (${rows.length}件)`} extra={rows.some((r) => r.amount !== undefined) && <span>合計 <b className="tnum">{yen(rows.reduce((a, r) => a + Number(r.amount ?? r.value ?? 0), 0))}</b></span>} styles={{ body: { padding: 0 } }}>
          <Table rowKey={(r) => String(r.id ?? r.item)} size="middle" dataSource={rows} pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: "処理対象のデータはありません" }}
            columns={def.cols.map((c) => ({ title: c.title, dataIndex: c.key, align: c.money || c.num ? ("right" as const) : undefined, render: (v: unknown) => (c.money ? <Money v={Number(v ?? 0)} /> : c.key === "status" || c.key === "sendStatus" ? <StatusTag s={String(v)} /> : String(v ?? "")) }))} />
          <div className="flex items-center gap-3 border-t border-line2 px-4 py-3">
            <Note>3. 実行すると業務データの更新と外部システムへの連携 (プロトタイプではログ記録) を行います。</Note>
            <Button className="ml-auto" type="primary" icon={<ThunderboltOutlined />} loading={loading} disabled={!rows.length && k !== "closing"} onClick={() => { setStep(2); exec(); }}>{def.execLabel}</Button>
          </div>
        </Card>
      )}
      {result && <Card title="4. 結果"><Result status="success" title={`${def.label}が完了しました`} subTitle={`対象 ${result.count} 件${result.total ? ` / 合計 ${yen(result.total)}` : ""}。外部連携ログに記録しました。`}
        extra={[<Button key="a" onClick={() => { setStep(0); setRows([]); setResult(null); }}>もう一度実行</Button>, <Button key="b" href="/integrations">連携ログを見る</Button>]} /></Card>}
    </>
  );
}
