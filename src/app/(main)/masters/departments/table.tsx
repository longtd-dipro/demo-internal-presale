"use client";
import { Table, Tag } from "antd";
export default function DeptTable({ rows }: { rows: { id: number; code: string; name: string; active: boolean; members: number }[] }) {
  return <Table rowKey="id" size="middle" pagination={false} dataSource={rows} columns={[{ title: "部門コード", dataIndex: "code", width: 120 }, { title: "部門名称", dataIndex: "name" }, { title: "所属人数", dataIndex: "members", align: "right", width: 100 }, { title: "有効", dataIndex: "active", width: 80, render: (v) => (v ? <Tag color="success">有効</Tag> : <Tag>無効</Tag>) }]} />;
}
