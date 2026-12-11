"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, DatePicker, Table } from "antd";
import { CheckOutlined, DownloadOutlined, PrinterOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Money, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { reportDef } from "@/lib/batches";
import { downloadCsv } from "@/lib/csv";
import { yen } from "@/lib/format";

type Row = Record<string, unknown> & { id?: number | string };

export default function ReportClient({ k, month, rows, canConfirm }: { k: string; month: string; rows: Row[]; canConfirm: boolean }) {
  const def = reportDef(k)!;
  const router = useRouter();
  const { call, loading } = useApi();
  const [sel, setSel] = useState<number[]>([]);
  const total = def.cols.filter((c) => c.money).map((c) => [c.title, rows.reduce((a, r) => a + Number(r[c.key] ?? 0), 0)] as const);
  const csv = () => downloadCsv(def.label, rows.map((r) => Object.fromEntries(def.cols.map((c) => [c.title, r[c.key]]))));
  const exportTable = async (table: string, label: string) => {
    const r = await call<{ rows: Record<string, unknown>[] }>("GET", `/api/reports/external_export?table=${table}`, undefined, { refresh: false });
    if (r) downloadCsv(`外部データ出力_${label}`, r.rows);
  };
  const rowLink = (r: Row) => (k === "site_attendance" ? `/reports/site_attendance/${r.id}` : null);
  return (
    <>
      <PageHeader title={def.label} sc={def.sc.length ? `SC${def.sc.join("・")}` : undefined} desc={def.desc}
        extra={<>
          {def.month && <DatePicker picker="month" value={dayjs(month + "-01")} allowClear={false} onChange={(v) => v && router.push(`/reports/${k}?month=${v.format("YYYY-MM")}`)} />}
          {def.print && <Button icon={<PrinterOutlined />} onClick={() => window.print()}>印刷 / PDF</Button>}
          <Button icon={<DownloadOutlined />} onClick={csv}>CSV / Excel 出力</Button>
          {def.confirm && canConfirm && <Button type="primary" icon={<CheckOutlined />} disabled={!sel.length} loading={loading} onClick={async () => { if (await call("POST", `/api/reports/${k}`, { ids: sel }, { success: "確認済にしました" })) setSel([]); }}>確認済にする ({sel.length})</Button>}
        </>} />
      {total.length > 0 && <div className="flex flex-wrap gap-6 rounded-lg border border-line bg-white px-5 py-3">{total.map(([t, v]) => <span key={t}>{t} 合計 <b className="ml-1 text-lg tnum">{yen(v)}</b></span>)}<span className="text-mute">{rows.length} 件</span></div>}
      <Card styles={{ body: { padding: 0 } }}>
        <Table<Row> rowKey={(r) => String(r.id ?? JSON.stringify(r))} size="middle" dataSource={rows} pagination={{ pageSize: 30, hideOnSinglePage: true }} scroll={{ x: 900 }} locale={{ emptyText: "該当するデータはありません" }}
          rowSelection={def.confirm ? { selectedRowKeys: sel, onChange: (x) => setSel(x as number[]), getCheckboxProps: (r) => ({ disabled: r.confirmed === "確認済" }) } : undefined}
          rowClassName={(r) => (rowLink(r) ? "row-click" : "")} onRow={(r) => ({ "data-href": rowLink(r) ?? undefined, onClick: () => { const l = rowLink(r); if (l) router.push(l); } }) as React.HTMLAttributes<HTMLElement>}
          columns={[
            ...def.cols.map((c) => ({
              title: c.title, dataIndex: c.key, align: c.money || c.num ? ("right" as const) : undefined,
              render: (v: unknown) => (c.money ? <Money v={Number(v ?? 0)} /> : ["status", "confirmed", "state"].includes(c.key) ? <StatusTag s={String(v)} /> : String(v ?? "")),
            })),
            ...(k === "external_export" ? [{ title: "", key: "x", width: 120, render: (_: unknown, r: Row) => <Button size="small" icon={<DownloadOutlined />} onClick={() => exportTable(String(r.table), String(r.label))}>CSV出力</Button> }] : []),
          ]} />
      </Card>
    </>
  );
}
