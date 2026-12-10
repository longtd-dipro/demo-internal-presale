"use client";
import { useState } from "react";
import { Card, Menu, Table, Tag } from "antd";
import CrudTable from "@/components/CrudTable";
import { Note, PageHeader } from "@/components/ui";
import { ROLES, type Role } from "@/lib/permissions";

type Item = { id: number; category: string; code: string; name: string; extra: Record<string, string | number>; sortOrder: number; active: boolean };
type Emp = { id: number; code: string; name: string; dept: string | null; position: string | null; role: string; locked: boolean; email: string | null };

const CATS: [string, string, string, string?][] = [
  ["unit", "共通", "単位マスタ"], ["tax", "共通", "消費税マスタ", "税率変更時はレコード追加のみで対応"], ["market", "共通", "市場コードマスタ"], ["office", "共通", "営業所マスタ", "法第40条の3 帳簿の必要事項に使用"],
  ["account", "会計", "勘定科目マスタ", "Galileopt から CSV 取込で維持"], ["bank", "会計", "銀行マスタ"], ["payterm", "会計", "支払条件マスタ"],
  ["worktype", "工事", "工種マスタ"], ["costitem", "工事", "費目マスタ"],
];

export default function MastersClient({ items, employees, canEdit, initialCat }: { items: Item[]; employees: Emp[]; canEdit: boolean; initialCat?: string }) {
  const [cat, setCat] = useState(initialCat ?? "unit");
  const meta = CATS.find((c) => c[0] === cat);
  const groups = [...new Set(CATS.map((c) => c[1]))];
  return (
    <>
      <PageHeader title="マスタ管理" sc="SC118" desc="各種マスタの一覧・登録。編集はシステム管理者・総務課長のみ (権限シート No.53)。" />
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card styles={{ body: { padding: 4 } }}>
          <Menu mode="inline" selectedKeys={[cat]} onClick={(e) => setCat(e.key)} className="!border-0"
            items={[...groups.map((g) => ({ type: "group" as const, label: g, children: CATS.filter((c) => c[1] === g).map((c) => ({ key: c[0], label: c[2] })) })),
              { type: "group" as const, label: "組織", children: [{ key: "employee", label: "従業員マスタ" }] }]} />
        </Card>
        <div className="flex flex-col gap-3">
          {cat === "employee" ? (
            <>
              <Note>従業員マスタは Galileopt からの定期 CSV 取込が正です (権限シート No.54)。ロック解除・権限変更は管理者が行います。</Note>
              <Card styles={{ body: { padding: 0 } }}>
                <Table<Emp> rowKey="id" size="middle" dataSource={employees} pagination={false} columns={[
                  { title: "社員コード", dataIndex: "code", width: 110, render: (v) => <span className="font-mono">{v}</span> }, { title: "氏名", dataIndex: "name" }, { title: "所属", dataIndex: "dept" },
                  { title: "役職", dataIndex: "position", width: 90 }, { title: "権限グループ", dataIndex: "role", render: (v: Role) => <Tag>{ROLES[v]}</Tag> }, { title: "メール", dataIndex: "email" },
                  { title: "状態", dataIndex: "locked", width: 90, render: (v) => (v ? <Tag color="error">ロック中</Tag> : <Tag color="success">有効</Tag>) },
                ]} />
              </Card>
            </>
          ) : (
            <>
              {meta?.[3] && <Note>{meta[3]}</Note>}
              <CrudTable<Item> key={cat} entity="masters" label={meta?.[2] ?? "マスタ"} rows={items.filter((i) => i.category === cat)} canEdit={canEdit} canDelete={canEdit} searchKeys={["code", "name"]}
                defaults={{ category: cat, active: true, sortOrder: items.filter((i) => i.category === cat).length + 1 }}
                fields={[{ name: "code", label: "コード", required: true, span: 8 }, { name: "name", label: "名称", required: true, span: 16 }, { name: "sortOrder", label: "表示順", type: "number", span: 8 }, { name: "active", label: "有効", type: "switch", span: 8 }, { name: "category", label: "区分", disabled: true, span: 8 }]}
                columns={[
                  { title: "コード", dataIndex: "code", width: 120, render: (v) => <span className="font-mono">{v}</span> }, { title: "名称", dataIndex: "name" },
                  { title: "属性", dataIndex: "extra", render: (v: Record<string, unknown>) => Object.entries(v ?? {}).map(([k, x]) => <Tag key={k}>{k}: {String(x)}</Tag>) },
                  { title: "表示順", dataIndex: "sortOrder", width: 80, align: "right" }, { title: "有効", dataIndex: "active", width: 80, render: (v) => (v ? <Tag color="success">有効</Tag> : <Tag>無効</Tag>) },
                ]} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
