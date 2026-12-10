"use client";
import { Tag } from "antd";
import CrudTable from "@/components/CrudTable";
import { PageHeader } from "@/components/ui";
import { buildingFields } from "@/lib/fields";
import type { Options } from "@/lib/server/queries";

type Row = { id: number; code: string; name: string; use: string | null; area: string | null; builtYear: number | null; owner: string | null; staff: string | null; maintContract: boolean; nextMaint: string | null; deals: number };

export default function BuildingsClient({ rows, opts }: { rows: Row[]; opts: Options }) {
  const year = new Date().getFullYear();
  return (
    <>
      <PageHeader title="建物台帳" sc="SC07" desc="管理対象の建物・物件情報。商談・受注の起点となり、竣工後10年超の建物は更新提案の対象としてアラート表示します。" />
      <CrudTable<Row> entity="buildings" label="建物台帳" rows={rows} fields={buildingFields(opts)} detailHref={(r) => `/buildings/${r.id}`} canDelete
        searchKeys={["code", "name", "use", "area", "owner"]} defaults={{ maintContract: false }}
        columns={[
          { title: "建物IDNo.", dataIndex: "code", width: 110, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "建物名称", dataIndex: "name", render: (v, r) => <div className="font-medium">{v}{r.builtYear && year - r.builtYear >= 10 && <Tag color="warning" variant="filled" className="!ml-2">更新提案対象</Tag>}</div> },
          { title: "用途", dataIndex: "use", width: 100 }, { title: "エリア", dataIndex: "area", width: 110 }, { title: "施主", dataIndex: "owner", width: 170 },
          { title: "竣工年", dataIndex: "builtYear", width: 90, sorter: (a, b) => (a.builtYear ?? 0) - (b.builtYear ?? 0) },
          { title: "メンテ契約", dataIndex: "maintContract", width: 100, render: (v) => (v ? <Tag color="success" variant="filled">あり</Tag> : <Tag variant="filled">なし</Tag>) },
          { title: "次回点検", dataIndex: "nextMaint", width: 150 }, { title: "CKC窓口", dataIndex: "staff", width: 100 }, { title: "商談", dataIndex: "deals", width: 70, align: "right" },
        ]} />
    </>
  );
}
