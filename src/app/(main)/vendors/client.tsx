"use client";
import { useState } from "react";
import { Segmented, Tag } from "antd";
import dayjs from "dayjs";
import CrudTable from "@/components/CrudTable";
import { Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { vendorFields } from "@/lib/fields";
import { ymd } from "@/lib/format";

type Row = { id: number; code: string; name: string; kind: string; status: string; tel: string | null; payDay: string | null; payMethod: string | null; btob: boolean; creditLimit: number; creditRank: string | null; lastTradeAt: string | null; ar: number; ap: number };

export default function VendorsClient({ rows, canDelete, banks }: { rows: Row[]; canDelete: boolean; banks: { value: string; label: string }[] }) {
  const [kind, setKind] = useState("全て");
  const list = rows.filter((r) => kind === "全て" || r.kind === kind || (kind === "審査待ち" && ["仮登録", "審査中"].includes(r.status)));
  const dormant = rows.filter((r) => r.lastTradeAt && dayjs(r.lastTradeAt).isBefore(dayjs().subtract(3, "year")));
  return (
    <>
      <PageHeader title="取引先・与信" sc="SC106" desc="得意先・仕入先・協力会社を統合管理。仮登録 → 与信審査 → 本登録 (総務課長承認) の後に発注できます。会計・BtoB へ自動連携。" />
      {dormant.length > 0 && <Note tone="warn">最終取引から3年以上経過した取引先が {dormant.length} 件あります。再取引には再承認が必要です。</Note>}
      <CrudTable<Row> entity="vendors" label="取引先" rows={list} fields={vendorFields()} detailHref={(r) => `/vendors/${r.id}`} canDelete={canDelete}
        onValuesChange={(c, set) => { if (typeof c.bankCode === "string") { const b = banks.find((x) => x.value === c.bankCode); if (b) set({ bankName: b.label }); } }}
        searchKeys={["code", "name", "kind", "tel"]} defaults={{ kind: "協力会社", status: "仮登録", closingDay: "末日", payDay: "翌月末", payMethod: "振込", accountType: "普通", btob: false }}
        toolbar={<Segmented value={kind} onChange={(v) => setKind(v as string)} options={["全て", "得意先", "仕入先", "協力会社", "審査待ち"]} />}
        columns={[
          { title: "コード", dataIndex: "code", width: 90, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "取引先名", dataIndex: "name", render: (v, r) => <span className="font-medium">{v}{r.btob && <Tag color="blue" variant="filled" className="!ml-2">BtoB</Tag>}</span> },
          { title: "区分", dataIndex: "kind", width: 90 }, { title: "登録状態", dataIndex: "status", width: 90, render: (v) => <StatusTag s={v} /> },
          { title: "与信", key: "c", width: 150, render: (_, r) => (r.kind === "得意先" ? <span>{r.creditRank} / <Money v={r.creditLimit} /></span> : "—") },
          { title: "売掛残", dataIndex: "ar", align: "right", width: 130, render: (v, r) => (r.kind === "得意先" ? <span className={r.creditLimit && v > r.creditLimit ? "font-bold text-err" : ""}><Money v={v} /></span> : "—") },
          { title: "買掛残 (未払検収)", dataIndex: "ap", align: "right", width: 140, render: (v, r) => (r.kind !== "得意先" ? <Money v={v} /> : "—") },
          { title: "支払条件", key: "p", width: 140, render: (_, r) => (r.kind !== "得意先" ? `${r.payDay ?? ""} ${r.payMethod ?? ""}` : "—") },
          { title: "最終取引日", dataIndex: "lastTradeAt", width: 110, render: ymd },
        ]} />
    </>
  );
}
