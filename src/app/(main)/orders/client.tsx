"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Segmented, Select } from "antd";
import { DownloadOutlined, PlusOutlined } from "@ant-design/icons";
import { Kpi, PageHeader } from "@/components/ui";
import SitesTable from "@/components/domain/SitesTable";
import FormModal, { type Field } from "@/components/FormModal";
import { useApi } from "@/components/useApi";
import { downloadCsv } from "@/lib/csv";
import { oku } from "@/lib/format";
import type { Options, OrderSummary } from "@/lib/server/queries";

type Row = OrderSummary & { alerts: string[] };

export function orderFields(opts: Options): Field[] {
  return [
    { name: "dealId", label: "商談", type: "select", options: opts.deals, span: 24 },
    { name: "name", label: "工事名称", required: true, span: 24 },
    { name: "regType", label: "登録区分", type: "select", options: ["新規受注", "追加工事"], required: true, span: 8, extra: "追加工事は新しい受注No.で登録 (既存工事の予算変更は実行予算タブで)" },
    { name: "parentOrderId", label: "元工事 (追加工事の場合)", type: "select", options: opts.orders, span: 16 },
    { name: "customerId", label: "客先 (注文者)", type: "select", options: opts.customers, required: true },
    { name: "buildingId", label: "建物", type: "select", options: opts.buildings },
    { name: "kind", label: "工事区分", type: "select", options: ["新築", "改修", "更新", "保守", "メンテ"], required: true, span: 6 },
    { name: "contractAmount", label: "受注金額 (税抜)", type: "money", required: true, span: 9 },
    { name: "orderBudget", label: "受注時予算 (営業)", type: "money", span: 9 },
    { name: "contractDate", label: "契約日", type: "date", span: 8 },
    { name: "startDate", label: "契約工期 (開始)", type: "date", required: true, span: 8 },
    { name: "endDate", label: "契約工期 (終了)", type: "date", required: true, span: 8 },
    { name: "salesId", label: "営業担当", type: "select", options: opts.employees, span: 8 },
    { name: "managerId", label: "工事担当", type: "select", options: opts.employees, span: 8 },
    { name: "departmentId", label: "施工担当部署", type: "select", options: opts.departments, span: 8 },
    { name: "clientPoNo", label: "客先注文番号", span: 8 },
    { name: "clientPoPath", label: "客先注文書 NAS Path", span: 16 },
    { name: "site", label: "現場住所", span: 24 },
    { name: "note", label: "備考", type: "textarea", span: 24 },
  ];
}

export default function OrdersClient({ rows, opts, q: q0, dealId }: { rows: Row[]; opts: Options; q?: string; dealId?: number }) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [q, setQ] = useState(q0 ?? "");
  const [comp, setComp] = useState<string>("未成");
  const [mgr, setMgr] = useState<number | undefined>();
  const [open, setOpen] = useState(!!dealId);
  const fields = useMemo(() => orderFields(opts), [opts]);
  const deal = dealId ? opts.deals.find((d) => d.value === dealId) : undefined;

  const list = rows.filter((r) => (comp === "全て" || r.completion === comp) && (!mgr || r.managerId === mgr) && (!q || `${r.code}${r.name}${r.customer}`.includes(q)));
  const sum = (k: "contractAmount" | "budget" | "cost" | "billed") => list.reduce((a, r) => a + r[k], 0);

  return (
    <>
      <PageHeader title="受注・工事台帳" sc="SC13" desc="受注情報・実行予算・発注・原価・請求をひとつの工事台帳で管理"
        extra={<>
          <Button icon={<DownloadOutlined />} onClick={() => downloadCsv("受注一覧", list.map((r) => ({ 受注No: r.code, 工事名称: r.name, 客先: r.customer, 受注金額: r.contractAmount, 実行予算: r.budget, 原価実績: r.cost, 請求済: r.billed, 進捗: r.progress, 完成区分: r.completion })))}>データ出力</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>受注登録</Button>
        </>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="受注金額 合計" value={oku(sum("contractAmount"))} unit="億円" sub={`${list.length}件`} />
        <Kpi label="実行予算 合計" value={oku(sum("budget"))} unit="億円" color="teal" sub={`予定粗利率 ${sum("contractAmount") ? (((sum("contractAmount") - sum("budget")) / sum("contractAmount")) * 100).toFixed(1) : 0}%`} />
        <Kpi label="原価実績 合計" value={oku(sum("cost"))} unit="億円" color="warn" sub={`予算消化 ${sum("budget") ? ((sum("cost") / sum("budget")) * 100).toFixed(1) : 0}%`} />
        <Kpi label="請求済 合計" value={oku(sum("billed"))} unit="億円" color="ok" sub={`未請求 ${oku(sum("contractAmount") - sum("billed"))}億円`} />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Input.Search placeholder="受注No.・工事名称・客先" allowClear defaultValue={q} className="!w-[300px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
          <Segmented value={comp} onChange={(v) => setComp(v as string)} options={["未成", "完成", "全て"]} />
          <Select allowClear placeholder="工事担当" className="w-[160px]" value={mgr} onChange={setMgr} options={opts.employees.filter((e) => e.role.startsWith("tech"))} />
          <span className="ml-auto text-sm text-mute">{list.length} 件</span>
        </div>
        <SitesTable rows={list} />
      </Card>
      <FormModal open={open} title="受注登録" fields={fields} loading={loading} onCancel={() => setOpen(false)}
        initial={deal ? { dealId, name: deal.label.replace(/^\S+\s/, ""), regType: "新規受注" } : { kind: "改修", regType: "新規受注" }}
        onSubmit={async (v) => { const r = await call<{ id: number }>("POST", "/api/orders", v, { success: "受注を登録しました (下書き)" }); if (r) { setOpen(false); router.push(`/orders/${r.id}`); } }} />
    </>
  );
}
