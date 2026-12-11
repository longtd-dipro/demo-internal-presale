"use client";
import { useState } from "react";
import { Button, Popconfirm, Space, Tag } from "antd";
import { DeleteOutlined, KeyOutlined, StopOutlined, UnlockOutlined } from "@ant-design/icons";
import CrudTable from "@/components/CrudTable";
import FormModal, { type Field } from "@/components/FormModal";
import { Note, PageHeader } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { ROLES, type Role } from "@/lib/permissions";

type Row = { id: number; code: string; name: string; kana: string | null; departmentId: number | null; dept: string | null; position: string | null; role: string; email: string | null; wageRank: string | null; active: boolean; locked: boolean; failed: number };

export default function EmployeesClient({ rows, departments, canEdit }: { rows: Row[]; departments: { value: number; label: string }[]; canEdit: boolean }) {
  const { call, loading } = useApi();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const fields: Field[] = [
    { name: "code", label: "社員コード (ログインID)", required: true, span: 8 }, { name: "name", label: "氏名", required: true, span: 8 }, { name: "kana", label: "フリガナ", span: 8 },
    { name: "departmentId", label: "所属部門", type: "select", options: departments }, { name: "position", label: "役職", type: "select", options: ["取締役", "部長", "次長", "課長", "課員", "管理者"] },
    { name: "role", label: "権限グループ", type: "select", options: Object.entries(ROLES).map(([value, label]) => ({ value, label })), required: true }, { name: "wageRank", label: "賃金ランク", type: "select", options: ["A", "B", "C"] },
    { name: "email", label: "メールアドレス", span: 24 },
  ];
  const act = (r: Row, action: string, msg: string) => call("POST", `/api/employees/${r.id}`, { action }, { success: msg });
  return (
    <>
      <PageHeader title="社員マスタ" sc="SC130-131" desc="社員の登録・変更、ロック解除、アカウントの停止・削除。Galileopt からの定期 CSV 取込が正 (本番)。初期パスワードは「password」。" />
      <Note>ログインに 5 回失敗したアカウントは「ロック中」になります。権限を持つ管理者 (総務課長) がロック解除します。</Note>
      <CrudTable<Row> entity="employees" label="社員" rows={rows} fields={[]} canEdit={false} searchKeys={["code", "name", "kana", "dept"]}
        toolbar={canEdit && <Button type="primary" onClick={() => setEdit("new")}>社員登録</Button>}
        columns={[
          { title: "社員コード", dataIndex: "code", width: 110, render: (v) => <span className="font-mono">{v}</span> }, { title: "氏名", dataIndex: "name", render: (v, r) => <div><div className="font-medium">{v}</div><div className="text-xs text-mute">{r.kana}</div></div> },
          { title: "所属", dataIndex: "dept" }, { title: "役職", dataIndex: "position", width: 90 }, { title: "権限グループ", dataIndex: "role", render: (v: Role) => <Tag>{ROLES[v]}</Tag> },
          { title: "状態", key: "st", width: 110, render: (_, r) => (!r.active ? <Tag color="default">停止中</Tag> : r.locked ? <Tag color="error">ロック中</Tag> : <Tag color="success">有効</Tag>) },
          ...(canEdit ? [{
            title: "操作", key: "a", width: 330, render: (_: unknown, r: Row) => (
              <Space size={4} wrap onClick={(e) => e.stopPropagation()}>
                <Button size="small" onClick={() => setEdit(r)}>編集</Button>
                {r.locked && <Button size="small" type="primary" icon={<UnlockOutlined />} loading={loading} onClick={() => act(r, "unlock", "ロックを解除しました")}>ロック解除</Button>}
                <Popconfirm title="パスワードを初期化 (password) しますか?" onConfirm={() => act(r, "reset", "パスワードを初期化しました")}><Button size="small" icon={<KeyOutlined />}>PW初期化</Button></Popconfirm>
                {r.active ? <Popconfirm title="アカウントを停止しますか? (ログイン不可)" onConfirm={() => act(r, "deactivate", "アカウントを停止しました")}><Button size="small" icon={<StopOutlined />}>停止</Button></Popconfirm>
                  : <Button size="small" onClick={() => act(r, "activate", "アカウントを再開しました")}>再開</Button>}
                <Popconfirm title="アカウントを削除しますか?" onConfirm={() => call("DELETE", `/api/employees/${r.id}`, undefined, { success: "削除しました" })}><Button size="small" danger icon={<DeleteOutlined />} /></Popconfirm>
              </Space>
            ),
          }] : []),
        ]} />
      <FormModal open={edit !== null} title={edit === "new" ? "社員登録" : "社員情報の編集"} fields={fields} loading={loading} initial={edit === "new" ? { role: "sales", position: "課員" } : (edit as Record<string, unknown> | null) ?? undefined} onCancel={() => setEdit(null)}
        onSubmit={async (v) => {
          const r = edit === "new" ? await call("POST", "/api/employees", v, { success: "社員を登録しました (初期パスワード: password)" }) : await call("POST", `/api/employees/${(edit as Row).id}`, { action: "update", values: v }, { success: "保存しました" });
          if (r) setEdit(null);
        }} />
    </>
  );
}
