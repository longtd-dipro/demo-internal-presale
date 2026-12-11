"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Popconfirm, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import FormModal, { type Field } from "./FormModal";
import { useApi } from "./useApi";
import { downloadCsv } from "@/lib/csv";

/** 汎用 一覧 + 登録/編集/削除 (/api/crud/[entity]) */
export default function CrudTable<T extends { id: number }>({
  entity, label, rows, columns, fields, detailHref, canEdit = true, canDelete, searchKeys, toolbar, defaults, pageSize = 20, openNew, onValuesChange, toPayload, toForm,
}: {
  entity: string; label: string; rows: T[]; columns: ColumnsType<T>; fields: Field[]; detailHref?: (r: T) => string; canEdit?: boolean; canDelete?: boolean;
  searchKeys?: (keyof T)[]; toolbar?: React.ReactNode; defaults?: Record<string, unknown>; pageSize?: number; openNew?: boolean; onValuesChange?: React.ComponentProps<typeof FormModal>["onValuesChange"];
  toPayload?: (v: Record<string, unknown>) => Record<string, unknown>; toForm?: (r: T) => Record<string, unknown>;
}) {
  const router = useRouter();
  const { call, loading } = useApi();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<T | null | "new">(openNew ? "new" : null);
  const list = useMemo(() => (!q ? rows : rows.filter((r) => (searchKeys ?? (Object.keys(r) as (keyof T)[])).some((k) => String(r[k] ?? "").includes(q)))), [q, rows, searchKeys]);

  const cols: ColumnsType<T> = [
    ...columns,
    ...(canEdit ? [{
      title: "", key: "_a", width: canDelete ? 96 : 56, fixed: "right" as const,
      render: (_: unknown, r: T) => (
        <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="small" type="text" icon={<EditOutlined />} onClick={() => setEdit(r)} />
          {canDelete && <Popconfirm title="削除しますか?" onConfirm={() => call("DELETE", `/api/crud/${entity}/${r.id}`, undefined, { success: "削除しました" })}><Button size="small" type="text" danger icon={<DeleteOutlined />} /></Popconfirm>}
        </div>
      ),
    }] : []),
  ];

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
        <Input.Search placeholder="キーワード検索" allowClear className="!w-[280px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
        {toolbar}
        <span className="ml-auto text-sm text-mute">{list.length} 件</span>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv(label, list.map((r) => Object.fromEntries(fields.map((f) => [f.label, (r as Record<string, unknown>)[f.name]]))))}>データ出力</Button>
        {canEdit && <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit("new")}>新規登録</Button>}
      </div>
      <Table<T> rowKey="id" size="middle" columns={cols} dataSource={list} pagination={{ pageSize, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: "max-content" }}
        rowClassName={() => (detailHref ? "row-click" : "")} onRow={(r) => ({ "data-href": detailHref?.(r), onClick: () => detailHref && router.push(detailHref(r)) }) as React.HTMLAttributes<HTMLElement>} />
      <FormModal open={edit !== null} title={edit === "new" ? `${label} 新規登録` : `${label} 編集`} fields={fields} loading={loading} onValuesChange={onValuesChange}
        initial={edit === "new" ? defaults : edit ? (toForm ? toForm(edit as T) : (edit as unknown as Record<string, unknown>)) : undefined} onCancel={() => setEdit(null)}
        onSubmit={async (v0) => {
          const v = toPayload ? toPayload(v0) : v0;
          const r = edit === "new" ? await call<{ id: number }>("POST", `/api/crud/${entity}`, v, { success: "登録しました" }) : await call("PATCH", `/api/crud/${entity}/${(edit as T).id}`, v, { success: "保存しました" });
          if (r) setEdit(null);
        }} />
    </Card>
  );
}
