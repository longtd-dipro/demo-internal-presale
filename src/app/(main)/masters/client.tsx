"use client";
import Link from "next/link";
import { useState } from "react";
import { Card, Menu, Tag } from "antd";
import CrudTable from "@/components/CrudTable";
import { Note, PageHeader } from "@/components/ui";
import type { Field } from "@/components/FormModal";

type Item = { id: number; category: string; code: string; name: string; extra: Record<string, string | number>; sortOrder: number; active: boolean };
type Ex = { key: string; label: string; type?: Field["type"]; options?: string[] };
/** マスタ定義 (基本設計書 SC116〜153 / ETA 581〜773) */
const CATS: { key: string; group: string; label: string; note?: string; extra?: Ex[] }[] = [
  { key: "unit", group: "共通", label: "単位マスタ", extra: [{ key: "digits", label: "小数桁", type: "number" }] },
  { key: "tax", group: "共通", label: "消費税マスタ", note: "税率変更時はレコード追加のみで対応 (システム改修不要)", extra: [{ key: "rate", label: "税率(%)", type: "number" }, { key: "from", label: "適用開始日" }] },
  { key: "market", group: "共通", label: "市場コードマスタ", extra: [{ key: "dealer", label: "販売店コード" }, { key: "newType", label: "新設概説区分" }, { key: "ownerType", label: "施主業種区分" }] },
  { key: "area", group: "共通", label: "地域コードマスタ", extra: [{ key: "pref", label: "都道府県" }] },
  { key: "office", group: "共通", label: "営業所マスタ", note: "法第40条の3 帳簿の必要事項に使用", extra: [{ key: "address", label: "住所" }, { key: "rep", label: "代表者" }] },
  { key: "account", group: "会計", label: "勘定科目マスタ", note: "Galileopt から CSV 取込で維持", extra: [{ key: "kubun", label: "区分", type: "select", options: ["原価", "販管費", "資産", "負債"] }] },
  { key: "bank", group: "会計", label: "銀行マスタ", extra: [{ key: "branch", label: "支店コード" }, { key: "branchName", label: "支店名" }] },
  { key: "payterm", group: "会計", label: "支払条件マスタ", extra: [{ key: "close", label: "締日" }, { key: "pay", label: "支払日" }] },
  { key: "recog", group: "会計", label: "完成計上基準マスタ", extra: [{ key: "rule", label: "適用条件" }] },
  { key: "worktype", group: "工事", label: "工事項目マスタ (工種)" },
  { key: "costitem", group: "工事", label: "費目マスタ" },
  { key: "detail", group: "工事", label: "細目マスタ", extra: [{ key: "parent", label: "工事項目" }] },
  { key: "wagerank", group: "工事", label: "賃金ランクマスタ", extra: [{ key: "desc", label: "説明" }] },
  { key: "wage", group: "工事", label: "賃金単価マスタ", extra: [{ key: "rank", label: "賃金ランク" }, { key: "price", label: "時間単価(円)", type: "number" }] },
  { key: "item", group: "購買", label: "品目マスタ", extra: [{ key: "unit", label: "単位" }, { key: "price", label: "標準単価(円)", type: "number" }] },
  { key: "product", group: "購買", label: "商品マスタ", extra: [{ key: "maker", label: "メーカー" }, { key: "price", label: "定価(円)", type: "number" }] },
  { key: "equipment", group: "購買", label: "機器リストマスタ", extra: [{ key: "model", label: "型番" }, { key: "maker", label: "メーカー" }] },
  { key: "tmpl", group: "購買", label: "発注項目テンプレマスタ", note: "発注入力の「テンプレート」で明細を一括入力 (明細は JSON)", extra: [{ key: "kind", label: "発注種別", type: "select", options: ["工事発注", "機器発注", "アズビル発注"] }, { key: "lines", label: "明細 (JSON)", type: "textarea" }] },
  { key: "azbil_item", group: "アズビル", label: "アズビル商品マスタ", extra: [{ key: "listPrice", label: "定価(円)", type: "number" }, { key: "rate", label: "掛け率(%)", type: "number" }] },
  { key: "azbil_delivery", group: "アズビル", label: "アズビル納品マスタ", extra: [{ key: "address", label: "納品先住所" }] },
  { key: "spot_payee", group: "経費", label: "スポット支払先", extra: [{ key: "bank", label: "振込先" }] },
];

export default function MastersClient({ items, canEdit, initialCat }: { items: Item[]; employees: unknown[]; canEdit: boolean; initialCat?: string }) {
  const [cat, setCat] = useState(initialCat && CATS.some((c) => c.key === initialCat) ? initialCat : initialCat === "employee" ? "unit" : "unit");
  const meta = CATS.find((c) => c.key === cat)!;
  const groups = [...new Set(CATS.map((c) => c.group))];
  const fields: Field[] = [
    { name: "code", label: "コード", required: true, span: 8 }, { name: "name", label: "名称", required: true, span: 16 },
    ...(meta.extra ?? []).map((e) => ({ name: `x_${e.key}`, label: e.label, type: e.type, options: e.options, span: e.type === "textarea" ? 24 : 12 })),
    { name: "sortOrder", label: "表示順", type: "number", span: 8 }, { name: "active", label: "有効", type: "switch", span: 8 },
  ];
  return (
    <>
      <PageHeader title="マスタ管理" sc="SC116-153" desc="各種マスタの一覧・登録・CSV 出力。編集はシステム管理者・総務課長のみ (権限シート No.53)。" />
      <div className="grid gap-4 lg:grid-cols-[250px_1fr]">
        <Card styles={{ body: { padding: 4 } }}>
          <Menu mode="inline" selectedKeys={[cat]} onClick={(e) => setCat(e.key)} className="!border-0"
            items={[...groups.map((g) => ({ type: "group" as const, label: g, children: CATS.filter((c) => c.group === g).map((c) => ({ key: c.key, label: c.label })) })),
              { type: "group" as const, label: "組織", children: [{ key: "_emp", label: <Link href="/employees">社員マスタ →</Link> }, { key: "_dept", label: <Link href="/masters/departments">部署マスタ →</Link> }, { key: "_role", label: <Link href="/masters/roles">権限マスタ →</Link> }] }]} />
        </Card>
        <div className="flex flex-col gap-3">
          {meta.note && <Note>{meta.note}</Note>}
          <CrudTable<Item> key={cat} entity="masters" label={meta.label} rows={items.filter((i) => i.category === cat)} canEdit={canEdit} canDelete={canEdit} searchKeys={["code", "name"]} fields={fields}
            defaults={{ active: true, sortOrder: items.filter((i) => i.category === cat).length + 1 }}
            toForm={(r) => ({ ...r, ...Object.fromEntries(Object.entries(r.extra ?? {}).map(([k, v]) => [`x_${k}`, v])) })}
            toPayload={(v) => {
              const extra: Record<string, string | number> = {};
              for (const [k, x] of Object.entries(v)) if (k.startsWith("x_") && x !== null && x !== undefined && x !== "") extra[k.slice(2)] = x as string | number;
              return { category: cat, code: v.code, name: v.name, sortOrder: v.sortOrder ?? 0, active: v.active ?? true, extra };
            }}
            columns={[
              { title: "コード", dataIndex: "code", width: 120, render: (v) => <span className="font-mono">{v}</span> }, { title: "名称", dataIndex: "name" },
              ...(meta.extra ?? []).filter((e) => e.type !== "textarea").map((e) => ({ title: e.label, key: e.key, render: (_: unknown, r: Item) => String(r.extra?.[e.key] ?? "") })),
              { title: "表示順", dataIndex: "sortOrder", width: 80, align: "right" }, { title: "有効", dataIndex: "active", width: 80, render: (v) => (v ? <Tag color="success">有効</Tag> : <Tag>無効</Tag>) },
            ]} />
        </div>
      </div>
    </>
  );
}
