"use client";
import { Table, Tag } from "antd";
export default function RoleTable({ rows }: { rows: { key: string; name: string; screens: string[]; editMaster: boolean }[] }) {
  return <Table rowKey="key" size="middle" pagination={false} dataSource={rows} columns={[
    { title: "権限グループ", dataIndex: "name", width: 200 }, { title: "コード", dataIndex: "key", width: 120 },
    { title: "制限付き画面へのアクセス", dataIndex: "screens", render: (v: string[]) => v.map((x) => <Tag key={x}>{x}</Tag>) },
    { title: "マスタ編集", dataIndex: "editMaster", width: 110, render: (v) => (v ? <Tag color="success">可</Tag> : <Tag>不可</Tag>) },
  ]} />;
}
