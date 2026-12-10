"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Popconfirm, Switch } from "antd";
import { CopyOutlined, EditOutlined, PrinterOutlined, SendOutlined } from "@ant-design/icons";
import { DL, Kpi, PageHeader, StatusTag } from "@/components/ui";
import LineItems from "@/components/LineItems";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import HistoryList from "@/components/domain/HistoryList";
import EstimateEditor, { type EstInit, type EstLine } from "@/components/domain/EstimateEditor";
import { useApi } from "@/components/useApi";
import { pct, yen, ymd } from "@/lib/format";
import type { ApprovalRow, Options } from "@/lib/server/queries";

type Est = { id: number; code: string; dealId: number | null; title: string; issueDate: string; validUntil: string | null; isValid: boolean; submitTo: string | null; attention: string | null; amountList: number; amountNet: number; amountCost: number; status: string; note: string | null };

export default function EstimateDetailClient({ est: e, items, deal, approvals, history, opts }: { est: Est; items: EstLine[]; deal: { id: number; code: string; name: string } | null; approvals: ApprovalRow[]; history: Parameters<typeof HistoryList>[0]["rows"]; opts: Options }) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [init, setInit] = useState<EstInit | null>(null);
  const editable = ["下書き", "差戻し"].includes(e.status);
  const apr = approvals[0];
  return (
    <>
      <PageHeader title={<>{e.title} <StatusTag s={e.status} /></>} desc={<span className="font-mono">見積番号 {e.code}</span>} sc="SC12"
        extra={<>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>見積書印刷</Button>
          <Button icon={<CopyOutlined />} onClick={() => setInit({ ...e, id: undefined, items, issueDate: undefined })}>複製して新規</Button>
          {editable && <Button icon={<EditOutlined />} onClick={() => setInit({ ...e, items })}>修正</Button>}
          {editable && <Popconfirm title="見積の承認を申請しますか?" onConfirm={() => call("POST", "/api/submit", { type: "estimate", id: e.id }, { success: "承認申請しました" })}><Button type="primary" icon={<SendOutlined />} loading={loading}>承認申請</Button></Popconfirm>}
        </>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="見積金額 (定価)" value={yen(e.amountList)} />
        <Kpi label="見積金額 (仕切)" value={yen(e.amountNet)} color="teal" sub={e.amountList ? `仕切率 ${pct(e.amountNet / e.amountList)}` : ""} />
        <Kpi label="原価" value={yen(e.amountCost)} color="warn" />
        <Kpi label="粗利" value={yen(e.amountNet - e.amountCost)} color="ok" sub={e.amountNet ? `粗利率 ${pct(1 - e.amountCost / e.amountNet)}` : ""} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[8fr_4fr]">
        <Card title="見積内容">
          <DL items={[["商談", deal ? <Link key="d" href={`/deals/${deal.id}`}>{deal.code} {deal.name}</Link> : "—"], ["提出先", `${e.submitTo ?? ""} ${e.attention ?? ""}`], ["見積作成日", ymd(e.issueDate)], ["有効期限", ymd(e.validUntil)],
            ["有効/無効", <span key="v" className="flex items-center gap-2"><Switch size="small" checked={e.isValid} loading={loading} onChange={(v) => call("PUT", `/api/estimates/${e.id}`, { isValid: v }, { success: v ? "有効見積に設定しました (同一商談の他見積は無効)" : "無効にしました" })} />{e.isValid ? "有効" : "無効"}</span>],
            ["見積書保存場所", <span key="p" className="font-mono text-xs">{`\\\\shelter\\見積\\${e.code}.pdf`}</span>]]} />
          <div className="mt-5"><LineItems<EstLine> rows={items} readOnly onChange={() => {}} blank={() => items[0]} cols={[
            { key: "name", title: "名称" }, { key: "spec", title: "仕様" }, { key: "qty", title: "数量", type: "number" }, { key: "unit", title: "単位" },
            { key: "listPrice", title: "定価", type: "money" }, { key: "netPrice", title: "仕切", type: "money" }, { key: "costPrice", title: "原価", type: "money" },
          ]} /></div>
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="承認ルート">{apr ? <ApprovalRoute applicant={apr.applicant} createdAt={apr.createdAt} steps={apr.steps} /> : <span className="text-mute">未申請</span>}</Card>
          <Card title="履歴"><HistoryList rows={history} /></Card>
        </div>
      </div>
      <EstimateEditor open={!!init} init={init ?? {}} opts={opts} onClose={() => setInit(null)} onSaved={(id) => id !== e.id && router.push(`/estimates/${id}`)} />
    </>
  );
}
