"use client";
import { Table, Tag } from "antd";
import { StatusTag } from "@/components/ui";
import { ymd } from "@/lib/format";

type R = { key: string; date: string; who: string; type: string; hours: number; overtime: number; status: string };
export default function SiteDetailTable({ rows }: { rows: R[] }) {
  return <Table<R> rowKey="key" size="middle" dataSource={rows} pagination={{ pageSize: 30, hideOnSinglePage: true }} columns={[
    { title: "作業日", dataIndex: "date", width: 120, render: ymd }, { title: "作業者", dataIndex: "who" }, { title: "区分", dataIndex: "type", width: 100, render: (v) => <Tag color={v === "自社" ? "blue" : "orange"}>{v}</Tag> },
    { title: "定時(h)", dataIndex: "hours", align: "right", width: 90 }, { title: "残業(h)", dataIndex: "overtime", align: "right", width: 90 }, { title: "状態", dataIndex: "status", width: 100, render: (v) => <StatusTag s={v} /> },
  ]} />;
}
