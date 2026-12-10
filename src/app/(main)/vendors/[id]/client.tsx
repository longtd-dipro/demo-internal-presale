"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Card, Popconfirm, Steps, Table, Tabs } from "antd";
import { EditOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { DL, Money, PageHeader, StatusTag } from "@/components/ui";
import FormModal from "@/components/FormModal";
import HistoryList from "@/components/domain/HistoryList";
import { useApi } from "@/components/useApi";
import { vendorFields } from "@/lib/fields";
import { ymd } from "@/lib/format";

type V = Record<string, unknown> & { id: number; code: string; name: string; kind: string; status: string; btob: boolean; creditLimit: number };

export default function VendorDetailClient({ vendor: v, pos, invoices, history, canApprove }: {
  vendor: V; pos: { id: number; code: string; kind: string; title: string; orderName: string | null; issueDate: string; amount: number; status: string }[];
  invoices: { id: number; code: string; title: string; issueDate: string; amount: number; tax: number; received: number; status: string; orderId: number }[];
  history: Parameters<typeof HistoryList>[0]["rows"]; canApprove: boolean;
}) {
  const { call, loading } = useApi();
  const [edit, setEdit] = useState(false);
  const steps = ["仮登録", "審査中", "本登録"];
  const s = (k: string) => (v[k] as string | null) ?? "";
  return (
    <>
      <PageHeader title={<>{v.name} <StatusTag s={v.status} /></>} desc={<span className="font-mono">取引先コード {v.code} · {v.kind}</span>} sc="SC107"
        extra={<>
          <Button icon={<EditOutlined />} onClick={() => setEdit(true)}>編集</Button>
          {v.status === "仮登録" && <Button loading={loading} onClick={() => call("PATCH", `/api/crud/vendors/${v.id}`, { status: "審査中" }, { success: "与信審査を依頼しました" })}>与信審査へ</Button>}
          {v.status === "審査中" && canApprove && <Popconfirm title="与信審査を承認し本登録しますか?" onConfirm={() => call("PATCH", `/api/crud/vendors/${v.id}`, { status: "本登録" }, { success: "本登録しました (会計・BtoB へ連携)" })}><Button type="primary" icon={<SafetyCertificateOutlined />}>本登録 (与信承認)</Button></Popconfirm>}
        </>} />
      <Card><Steps size="small" current={v.status === "取引停止" ? 2 : steps.indexOf(v.status)} status={v.status === "取引停止" ? "error" : undefined} items={[{ title: "仮登録" }, { title: "与信審査" }, { title: v.status === "取引停止" ? "取引停止" : "本登録" }]} /></Card>
      <Card styles={{ body: { paddingTop: 4 } }}>
        <Tabs items={[
          { key: "b", label: "基本", children: <DL items={[["取引先名", v.name], ["フリガナ", s("kana")], ["区分", v.kind], ["住所", `${s("zip")} ${s("address")}`], ["電話番号", s("tel")], ["担当者", s("contact")], ["BtoB", v.btob ? "対応" : "非対応"], ["最終取引日", ymd(s("lastTradeAt"))], ["備考", s("note")]]} /> },
          { key: "p", label: "支払", children: <DL items={[["締切日", s("closingDay")], ["支払日", s("payDay")], ["支払区分", s("payMethod")], ["振込口座", `${s("bankName")} (${s("bankCode")}) ${s("branchName")} (${s("branchCode")}) ${s("accountType")} ${s("accountNo")}`], ["口座名義", s("accountName")]]} /> },
          { key: "c", label: "与信", children: <DL items={[["与信ランク", s("creditRank")], ["与信限度額", <Money key="c" v={v.creditLimit} />], ["登録状態", <StatusTag key="s" s={v.status} />]]} /> },
          { key: "po", label: `発注実績 (${pos.length})`, children: <Table size="small" rowKey="id" pagination={{ pageSize: 10, hideOnSinglePage: true }} dataSource={pos} columns={[
            { title: "発注No.", dataIndex: "code", render: (x, r) => <Link href={`/purchase-orders/${r.id}`}>{x}</Link> }, { title: "発注日", dataIndex: "issueDate", render: ymd }, { title: "種別", dataIndex: "kind" },
            { title: "工事", dataIndex: "orderName", ellipsis: true }, { title: "金額", dataIndex: "amount", align: "right", render: (x) => <Money v={x} /> }, { title: "", dataIndex: "status", render: (x) => <StatusTag s={x} /> }]} /> },
          { key: "inv", label: `請求 (${invoices.length})`, children: <Table size="small" rowKey="id" pagination={{ pageSize: 10, hideOnSinglePage: true }} dataSource={invoices} columns={[
            { title: "請求No.", dataIndex: "code", render: (x, r) => <Link href={`/orders/${r.orderId}?tab=billing`}>{x}</Link> }, { title: "請求日", dataIndex: "issueDate", render: ymd }, { title: "件名", dataIndex: "title", ellipsis: true },
            { title: "請求額 (税込)", key: "a", align: "right", render: (_, r) => <Money v={r.amount + r.tax} /> }, { title: "入金済", dataIndex: "received", align: "right", render: (x) => <Money v={x} /> }, { title: "", dataIndex: "status", render: (x) => <StatusTag s={x} /> }]} /> },
          { key: "h", label: "変更履歴", children: <HistoryList rows={history} /> },
        ]} />
      </Card>
      <FormModal open={edit} title="取引先の編集" fields={vendorFields()} initial={v} loading={loading} width={900} onCancel={() => setEdit(false)}
        onSubmit={async (x) => { if (await call("PATCH", `/api/crud/vendors/${v.id}`, x, { success: "保存しました" })) setEdit(false); }} />
    </>
  );
}
