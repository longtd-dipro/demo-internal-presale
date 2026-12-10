"use client";
import { useState } from "react";
import { Segmented } from "antd";
import CrudTable from "@/components/CrudTable";
import { Kpi, Money, PageHeader, StatusTag } from "@/components/ui";
import { DEAL_STAGES, dealFields } from "@/lib/fields";
import { oku, pct, ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Row = { id: number; code: string; name: string; kind: string; stage: string; rank: string; customer: string | null; staff: string | null; amountList: number; amountNet: number; amountCost: number; targetDate: string | null; salesMonth: string | null };
const RATE: Record<string, number> = { A: 0.8, B: 0.5, C: 0.2 };

export default function DealsClient({ rows, opts, openNew }: { rows: Row[]; opts: Options; openNew?: boolean }) {
  const [stage, setStage] = useState("進行中");
  const list = rows.filter((r) => stage === "全て" || (stage === "進行中" ? !["受注", "失注"].includes(r.stage) : r.stage === stage));
  const open = rows.filter((r) => !["受注", "失注"].includes(r.stage));
  const won = rows.filter((r) => r.stage === "受注").length, lost = rows.filter((r) => r.stage === "失注").length;
  return (
    <>
      <PageHeader title="商談管理" sc="SC09" desc="案件の商談情報 (引合〜受注)。有効見積の金額は承認時に商談金額へ自動反映されます。" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="進行中の商談" value={open.length} unit="件" sub={`商談金額 ${oku(open.reduce((a, r) => a + r.amountNet, 0))}億円`} />
        <Kpi label="受注見込 (確度加重)" value={oku(open.reduce((a, r) => a + r.amountNet * (RATE[r.rank] ?? 0), 0))} unit="億円" color="teal" sub="A=80% / B=50% / C=20%" />
        <Kpi label="受注率" value={pct(won / Math.max(1, won + lost), 0)} color="ok" sub={`受注 ${won} / 失注 ${lost}`} />
        <Kpi label="Aランク" value={open.filter((r) => r.rank === "A").length} unit="件" color="warn" />
      </div>
      <CrudTable<Row> openNew={openNew} entity="deals" label="商談" rows={list} fields={dealFields(opts)} detailHref={(r) => `/deals/${r.id}`} canDelete searchKeys={["code", "name", "customer", "staff"]}
        defaults={{ kind: "新規", stage: "引合", rank: "B" }}
        toolbar={<Segmented value={stage} onChange={(v) => setStage(v as string)} options={["進行中", ...DEAL_STAGES, "全て"]} />}
        columns={[
          { title: "商談IDNo.", dataIndex: "code", width: 120, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "商談名", dataIndex: "name", render: (v, r) => <div><div className="font-medium">{v}</div><div className="text-xs text-mute">{r.customer}</div></div> },
          { title: "確度", dataIndex: "rank", width: 70, align: "center", render: (v) => <b className={v === "A" ? "text-ok" : v === "C" ? "text-mute" : "text-warn"}>{v}</b> },
          { title: "ステージ", dataIndex: "stage", width: 100, render: (v) => <StatusTag s={v} /> },
          { title: "商談金額 (仕切)", dataIndex: "amountNet", align: "right", width: 150, sorter: (a, b) => a.amountNet - b.amountNet, render: (v) => <Money v={v} /> },
          { title: "原価率", key: "r", align: "right", width: 90, render: (_, r) => (r.amountNet ? pct(r.amountCost / r.amountNet) : "—") },
          { title: "営業担当", dataIndex: "staff", width: 100 }, { title: "受注目標日", dataIndex: "targetDate", width: 110, render: ymd }, { title: "売上時期", dataIndex: "salesMonth", width: 90 },
        ]} />
    </>
  );
}
