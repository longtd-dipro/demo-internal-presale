"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Card, Input, Modal, Segmented, Select, Table } from "antd";
import { ImportOutlined, LinkOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Inv = { id: number; code: string; orderId: number; orderCode: string | null; customer: string | null; title: string; issueDate: string; dueDate: string; amount: number; tax: number; received: number; status: string };
type Rc = { id: number; receivedDate: string; payerName: string; amount: number; method: string; source: string };

const SAMPLE = `入金日,振込依頼人名,金額\n${dayjs().format("YYYY-MM-DD")},ｻﾝﾜﾌﾄﾞｳｻﾝ(ｶ,11000000\n${dayjs().format("YYYY-MM-DD")},ｶ)ｵｵﾐﾔｼﾞｼﾖ,2200000`;

export default function InvoicesClient({ invoices, receipts, canMatch }: { invoices: Inv[]; receipts: Rc[]; canMatch: boolean }) {
  const { call, loading } = useApi();
  const [st, setSt] = useState("未入金");
  const [match, setMatch] = useState<Rc | null>(null);
  const [inv, setInv] = useState<number | undefined>();
  const [imp, setImp] = useState(false);
  const [csv, setCsv] = useState(SAMPLE);
  const statusOf = (r: Inv) => (r.status !== "入金済" && r.status !== "未発行" && dayjs(r.dueDate).isBefore(dayjs(), "day") ? "期日超過" : r.status);
  const list = invoices.filter((r) => st === "全て" || (st === "未入金" ? ["発行済", "一部入金"].includes(r.status) : st === "未発行" ? r.status === "未発行" : r.status === "入金済"));
  const open = invoices.filter((r) => ["発行済", "一部入金"].includes(r.status));
  const ar = open.reduce((a, r) => a + r.amount + r.tax - r.received, 0);
  const overdue = open.filter((r) => dayjs(r.dueDate).isBefore(dayjs(), "day"));

  /** 消込候補: 請求残と金額が一致するもの → 名義が近いもの の順 */
  const candidates = useMemo(() => {
    if (!match) return [];
    return open.map((r) => ({ r, remain: r.amount + r.tax - r.received }))
      .sort((a, b) => Number(b.remain === match.amount) - Number(a.remain === match.amount) || Math.abs(a.remain - match.amount) - Math.abs(b.remain - match.amount))
      .map(({ r, remain }) => ({ value: r.id, label: `${remain === match.amount ? "★ 金額一致 " : ""}${r.code} ${r.customer} 請求残 ${yen(remain)}` }));
  }, [match, open]);

  return (
    <>
      <PageHeader title="請求・入金消込" sc="SC99" desc="請求書の発行状況と、FBANK 入金明細の消込。消込結果は Galileopt へ入金仕訳として連携されます。"
        extra={canMatch && <Button icon={<ImportOutlined />} onClick={() => setImp(true)}>FBANK 入金明細取込</Button>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="売掛金残高 (税込)" value={yen(ar)} sub={`${open.length}件`} />
        <Kpi label="期日超過 (滞留債権)" value={overdue.length} unit="件" color="err" sub={yen(overdue.reduce((a, r) => a + r.amount + r.tax - r.received, 0))} />
        <Kpi label="未消込の入金" value={receipts.length} unit="件" color="warn" sub={yen(receipts.reduce((a, r) => a + r.amount, 0))} />
        <Kpi label="未発行の請求書" value={invoices.filter((r) => r.status === "未発行").length} unit="件" color="teal" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[7fr_5fr]">
        <Card title="請求書" extra={<Segmented size="small" value={st} onChange={(v) => setSt(v as string)} options={["未入金", "未発行", "入金済", "全て"]} />} styles={{ body: { padding: 0 } }}>
          <Table<Inv> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 12, hideOnSinglePage: true }} scroll={{ x: 900 }} columns={[
            { title: "請求No.", dataIndex: "code", width: 135, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
            { title: "客先 / 件名", key: "t", ellipsis: true, render: (_, r) => <div><div className="font-medium">{r.customer}</div><Link href={`/orders/${r.orderId}?tab=billing`} className="text-xs">{r.title}</Link></div> },
            { title: "支払期日", dataIndex: "dueDate", width: 105, render: ymd, sorter: (a, b) => a.dueDate.localeCompare(b.dueDate) },
            { title: "請求額(税込)", key: "a", align: "right", width: 130, render: (_, r) => <Money v={r.amount + r.tax} /> },
            { title: "請求残", key: "r", align: "right", width: 130, render: (_, r) => <Money v={r.amount + r.tax - r.received} /> },
            { title: "状態", key: "s", width: 90, render: (_, r) => <StatusTag s={statusOf(r)} /> },
          ]} />
        </Card>
        <Card title="未消込の入金 (FBANK)" styles={{ body: { padding: 0 } }}>
          <Table<Rc> rowKey="id" size="middle" dataSource={receipts} pagination={false} locale={{ emptyText: "未消込の入金はありません" }} columns={[
            { title: "入金日", dataIndex: "receivedDate", width: 105, render: ymd }, { title: "振込依頼人", dataIndex: "payerName", ellipsis: true },
            { title: "金額", dataIndex: "amount", align: "right", width: 130, render: (v) => <Money v={v} /> },
            { title: "", key: "a", width: 80, render: (_, r) => canMatch && <Button size="small" type="primary" icon={<LinkOutlined />} onClick={() => { setMatch(r); setInv(undefined); }}>消込</Button> },
          ]} />
        </Card>
      </div>
      <Modal open={!!match} title="入金消込" okText="消込実行" confirmLoading={loading} okButtonProps={{ disabled: !inv }} onCancel={() => setMatch(null)}
        onOk={async () => { if (await call("POST", `/api/receipts/${match!.id}/match`, { invoiceId: inv }, { success: "消込しました" })) setMatch(null); }}>
        {match && <>
          <div className="mb-3 rounded-md bg-bg p-3"><b>{match.payerName}</b><div className="text-sub">{ymd(match.receivedDate)} · {yen(match.amount)}</div></div>
          <Select className="w-full" placeholder="消込する請求書を選択" value={inv} onChange={setInv} options={candidates} showSearch={{ optionFilterProp: "label" }} />
          <Note>請求残と入金額が一致する請求書を先頭に表示しています。差額がある場合は「一部入金」となります。</Note>
        </>}
      </Modal>
      <Modal open={imp} title="FBANK 入金明細取込" okText="取込" confirmLoading={loading} onCancel={() => setImp(false)}
        onOk={async () => { if (await call("POST", "/api/receipts/import", { csv }, { success: "入金明細を取り込みました" })) setImp(false); }}>
        <p className="mb-2 text-sm text-sub">FBANK からダウンロードした入金明細 (CSV: 入金日,振込依頼人名,金額) を貼り付けてください。</p>
        <Input.TextArea rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono" />
      </Modal>
    </>
  );
}
