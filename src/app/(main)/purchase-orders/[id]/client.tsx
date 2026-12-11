"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Popconfirm, Steps, Table } from "antd";
import dayjs from "dayjs";
import FormModal from "@/components/FormModal";
import { EditOutlined, PrinterOutlined, SendOutlined } from "@ant-design/icons";
import { DL, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import LineItems from "@/components/LineItems";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import HistoryList from "@/components/domain/HistoryList";
import PoEditor, { type PoLine } from "@/components/domain/PoEditor";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";
import type { ApprovalRow, Options } from "@/lib/server/queries";

type Po = { id: number; code: string; orderId: number; vendorId: number; kind: string; costItem: string; title: string; issueDate: string; deliveryDate: string | null; amount: number; taxRate: number; status: string; sendStatus: string; specialNote: string | null;
  sentMethod: string | null; sentAt: string | null; ackStatus: string; ackDate: string | null; ackPath: string | null; jobNo: string | null; answeredDelivery: string | null; arrangedAt: string | null };
type Step = "sent" | "ack" | "arrange";

export default function PoDetailClient({ po, items, vendor, order, inspections, approvals, history, opts, canProcess }: {
  po: Po; items: PoLine[]; vendor: { name: string; status: string; btob: boolean; address: string | null }; order: { id: number; code: string; name: string };
  inspections: { id: number; code: string; inspectDate: string; rate: number; amount: number; status: string; source: string; paymentId: number | null }[];
  approvals: ApprovalRow[]; history: Parameters<typeof HistoryList>[0]["rows"]; opts: Options; canProcess: boolean;
}) {
  const [step, setStep] = useState<Step | null>(null);
  const today = dayjs().format("YYYY-MM-DD");
  const azbil = po.kind === "アズビル発注";
  const router = useRouter();
  const { call, loading } = useApi();
  const [edit, setEdit] = useState(false);
  const editable = ["下書き", "差戻し"].includes(po.status);
  const apr = approvals[0];
  return (
    <>
      <PageHeader title={<>{po.kind} {po.title} <StatusTag s={po.status} /></>} desc={<span className="font-mono">{po.code}</span>} sc={po.kind === "工事発注" ? "SC16" : po.kind === "機器発注" ? "SC17" : "SC18"}
        extra={<>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>注文書印刷</Button>
          {editable && <Button icon={<EditOutlined />} onClick={() => setEdit(true)}>修正</Button>}
          {po.status === "下書き" && <Popconfirm title="この発注を削除しますか?" onConfirm={async () => { if (await call("DELETE", `/api/purchase-orders/${po.id}`, undefined, { success: "削除しました", refresh: false })) router.push(`/orders/${po.orderId}?tab=purchase`); }}><Button danger>削除</Button></Popconfirm>}
          {editable && <Popconfirm title="発注の承認を申請しますか?" onConfirm={() => call("POST", "/api/submit", { type: "po", id: po.id }, { success: "承認申請しました" })}><Button type="primary" icon={<SendOutlined />} loading={loading}>承認申請</Button></Popconfirm>}
          {po.status === "承認済" && ["未送信", "エラー"].includes(po.sendStatus) && <Button type="primary" loading={loading} onClick={() => call("POST", "/api/purchase-orders/send", { ids: [po.id] }, { success: "送信しました" })}>{po.kind === "アズビル発注" ? "WebEDI 送信" : "BtoB 送信"}</Button>}
        </>} />
      {vendor.status !== "本登録" && <Note tone="warn">発注先「{vendor.name}」は{vendor.status}です。本登録 (与信承認) 後に承認申請できます。</Note>}
      <div className="grid gap-4 xl:grid-cols-[8fr_4fr]">
        <Card title="発注内容">
          <DL items={[
            ["工事", <Link key="o" href={`/orders/${order.id}?tab=purchase`}>{order.code} {order.name}</Link>], ["発注先", `${vendor.name}${vendor.btob ? " (BtoB対応)" : ""}`],
            ["発注種別", po.kind], ["費目", po.costItem], ["発注日", ymd(po.issueDate)], ["納期", ymd(po.deliveryDate)],
            ["発注金額 (税抜)", <Money key="m" v={po.amount} strong />], ["消費税", yen(Math.floor((po.amount * po.taxRate) / 100))], ["BtoB/EDI", <StatusTag key="s" s={po.sendStatus} />], ["特記事項", <span key="n" className="whitespace-pre-wrap">{po.specialNote}</span>],
          ]} />
          <div className="mt-5"><LineItems<PoLine> rows={items} readOnly onChange={() => {}} blank={() => items[0]} cols={[
            { key: "name", title: "品名・作業内容" }, { key: "spec", title: "仕様" }, { key: "qty", title: "数量", type: "number" }, { key: "unit", title: "単位" },
            { key: "unitPrice", title: "単価", type: "money" }, { key: "amount" as keyof PoLine & string, title: "金額", computed: (r) => Math.round(r.qty * r.unitPrice) },
          ]} /></div>
        </Card>
        <div className="flex flex-col gap-4">
          {po.status === "承認済" && <Card title="送付・注文請書 (業務)">
            <Steps size="small" direction="vertical" current={po.ackStatus === "受領済" ? 3 : po.sendStatus === "送信済" ? 1 : 0} items={[
              { title: "注文書送付", description: po.sendStatus === "送信済" ? `${po.sentMethod ?? ""} ${ymd(po.sentAt)}` : po.sendStatus === "対象外" ? "BtoB 対象外: PDF・紙で送付して記録" : "BtoB / WebEDI 送信待ち" },
              ...(azbil ? [{ title: "納期・番号確認 (アズビル)", description: po.arrangedAt ? `JOB ${po.jobNo} · 回答納期 ${ymd(po.answeredDelivery)}` : "JOB専用注文番号と回答納期を確認" }] : []),
              { title: "注文請書受領", description: po.ackStatus === "受領済" ? `${ymd(po.ackDate)}${po.ackPath ? ` · ${po.ackPath}` : ""}` : "未受領" },
            ]} />
            {canProcess && <div className="mt-2 flex flex-wrap gap-2">
              {po.sendStatus === "対象外" && <Button size="small" type="primary" onClick={() => setStep("sent")}>送付を記録</Button>}
              {azbil && <Button size="small" onClick={() => setStep("arrange")}>{po.arrangedAt ? "手配結果を修正" : "手配結果を確定"}</Button>}
              {po.sendStatus === "送信済" && po.ackStatus !== "受領済" && <Button size="small" type="primary" onClick={() => setStep("ack")}>注文請書を受領</Button>}
            </div>}
          </Card>}
          <Card title="承認ルート">{apr ? <ApprovalRoute applicant={apr.applicant} createdAt={apr.createdAt} steps={apr.steps} /> : <span className="text-mute">未申請</span>}</Card>
          <Card title="検収 (出来高査定)" extra={po.status === "承認済" && <Link href={`/inspections?po=${po.id}`}>検収入力 →</Link>} styles={{ body: { padding: 0 } }}>
            <Table size="small" rowKey="id" pagination={false} dataSource={inspections} columns={[
              { title: "検収日", dataIndex: "inspectDate", render: ymd }, { title: "出来高", dataIndex: "rate", render: (v) => `${v}%` },
              { title: "検収額", dataIndex: "amount", align: "right", render: (v) => <Money v={v} /> }, { title: "", dataIndex: "status", render: (v, r) => <StatusTag s={r.paymentId ? "支払済" : v} /> },
            ]} />
          </Card>
          <Card title="履歴"><HistoryList rows={history} /></Card>
        </div>
      </div>
      <FormModal open={step === "sent"} title="注文書送付の記録" loading={loading} onCancel={() => setStep(null)} initial={{ method: "PDF", date: today }}
        fields={[{ name: "method", label: "送付方法", type: "select", options: ["PDF", "紙"], required: true }, { name: "date", label: "送付日", type: "date", required: true }]}
        onSubmit={async (v) => { if (await call("POST", `/api/purchase-orders/${po.id}/progress`, { action: "sent", ...v }, { success: "送付を記録しました" })) setStep(null); }} />
      <FormModal open={step === "ack"} title="注文請書の受領" loading={loading} onCancel={() => setStep(null)} initial={{ date: today }}
        fields={[{ name: "date", label: "受領日", type: "date", required: true }, { name: "path", label: "注文請書 NAS Path", span: 24 }]}
        onSubmit={async (v) => { if (await call("POST", `/api/purchase-orders/${po.id}/progress`, { action: "ack", ...v }, { success: "注文請書を受領しました" })) setStep(null); }} />
      <FormModal open={step === "arrange"} title="手配結果の確定 (アズビル)" loading={loading} onCancel={() => setStep(null)} initial={{ jobNo: po.jobNo, answeredDelivery: po.answeredDelivery ?? po.deliveryDate }}
        fields={[{ name: "jobNo", label: "JOB専用注文番号", required: true }, { name: "answeredDelivery", label: "回答納期", type: "date", required: true }]}
        onSubmit={async (v) => { if (await call("POST", `/api/purchase-orders/${po.id}/progress`, { action: "arrange", ...v }, { success: "手配結果を確定しました" })) setStep(null); }} />
      <PoEditor open={edit} onClose={() => setEdit(false)} opts={opts} init={{ ...po, items }} />
    </>
  );
}
