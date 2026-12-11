"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button, Card, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Table } from "antd";
import { CheckOutlined, DeleteOutlined, ImportOutlined, LinkOutlined, LockOutlined, PlusOutlined, RollbackOutlined } from "@ant-design/icons";
import FormModal from "@/components/FormModal";
import dayjs from "dayjs";
import { Kpi, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { yen, ymd } from "@/lib/format";

type Inv = {
  id: number; code: string; orderId: number; orderCode: string | null; orderName: string | null; customer: string | null; title: string; issueDate: string; dueDate: string;
  amount: number; tax: number; received: number; status: string; kind: string; requester: string | null; note: string | null; nasPath: string | null; rejectReason: string | null; closingId: number | null;
};
type Alloc = { invoiceId: number; amount: number };
type Rc = { id: number; receivedDate: string; payerName: string; amount: number; method: string; source: string; status: string; noticePath: string | null; note: string | null; allocations: Alloc[] };

const SAMPLE = `入金日,振込依頼人名,金額\n${dayjs().format("YYYY-MM-DD")},ｻﾝﾜﾌﾄﾞｳｻﾝ(ｶ,11000000\n${dayjs().format("YYYY-MM-DD")},ｶ)ｵｵﾐﾔｼﾞｼﾖ,2200000`;
const fmt = (x: number | string | undefined) => `${x ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export default function InvoicesClient({ invoices, receipts, canMatch }: { invoices: Inv[]; receipts: Rc[]; canMatch: boolean }) {
  const { call, loading } = useApi();
  const requests = invoices.filter((r) => ["依頼中", "差戻し"].includes(r.status));
  const [st, setSt] = useState(canMatch && requests.some((r) => r.status === "依頼中") ? "請求依頼" : "未入金");
  const [alloc, setAlloc] = useState<Rc | null>(null);
  const [lines, setLines] = useState<Alloc[]>([]);
  const [notice, setNotice] = useState("");
  const [reject, setReject] = useState<Inv | null>(null);
  const [reason, setReason] = useState("");
  const [imp, setImp] = useState(false);
  const [csv, setCsv] = useState(SAMPLE);
  const [manual, setManual] = useState(false);
  const statusOf = (r: Inv) => (["発行済", "一部入金"].includes(r.status) && dayjs(r.dueDate).isBefore(dayjs(), "day") ? "期日超過" : r.status);
  const list = invoices.filter((r) => st === "全て" || (st === "請求依頼" ? ["依頼中", "差戻し"].includes(r.status) : st === "未入金" ? ["発行済", "一部入金"].includes(r.status) : st === "未発行" ? r.status === "未発行" : r.status === "入金済"));
  const open = invoices.filter((r) => ["発行済", "一部入金"].includes(r.status));
  const ar = open.reduce((a, r) => a + r.amount + r.tax - r.received, 0);
  const overdue = open.filter((r) => dayjs(r.dueDate).isBefore(dayjs(), "day"));
  const invOf = (id: number) => invoices.find((i) => i.id === id);

  /** 他の入金で配賦中 (未確定) の額を差し引いた請求残 */
  const remainOf = useMemo(() => {
    const pending = new Map<number, number>();
    receipts.filter((r) => r.status === "配賦済" && r.id !== alloc?.id).forEach((r) => r.allocations.forEach((a) => pending.set(a.invoiceId, (pending.get(a.invoiceId) ?? 0) + a.amount)));
    return (r: Inv) => r.amount + r.tax - r.received - (pending.get(r.id) ?? 0);
  }, [receipts, alloc]);

  /** 消込候補: 請求残と金額が一致するもの → 金額が近いもの の順 */
  const candidates = useMemo(() => {
    if (!alloc) return [];
    return open.map((r) => ({ r, remain: remainOf(r) })).filter((x) => x.remain > 0)
      .sort((a, b) => Number(b.remain === alloc.amount) - Number(a.remain === alloc.amount) || Math.abs(a.remain - alloc.amount) - Math.abs(b.remain - alloc.amount))
      .map(({ r, remain }) => ({ value: r.id, remain, label: `${remain === alloc.amount ? "★ 金額一致 " : ""}${r.code} ${r.customer} 請求残 ${yen(remain)}` }));
  }, [alloc, open, remainOf]);
  const allocated = lines.reduce((a, l) => a + (l.amount || 0), 0);

  const openAlloc = (r: Rc) => {
    setAlloc(r); setNotice(r.noticePath ?? "");
    setLines(r.allocations.length ? r.allocations : [{ invoiceId: 0, amount: r.amount }]);
  };
  const addInvoice = (id: number) => {
    const c = candidates.find((x) => x.value === id);
    const rest = Math.max(0, (alloc?.amount ?? 0) - allocated);
    setLines([...lines.filter((l) => l.invoiceId), { invoiceId: id, amount: Math.min(c?.remain ?? rest, rest || (c?.remain ?? 0)) }]);
  };

  return (
    <>
      <PageHeader title="請求・入金消込" sc="SC99" desc="営業からの請求依頼を受付 → 請求書発行。FBANK 入金明細を請求に配賦 → 消込確定。消込結果は Galileopt へ入金仕訳として連携されます。"
        extra={<>
          <Button icon={<LockOutlined />} href="/closing">売上月締</Button>
          {canMatch && <><Button icon={<PlusOutlined />} onClick={() => setManual(true)}>入金入力</Button><Button icon={<ImportOutlined />} onClick={() => setImp(true)}>FBANK 入金明細取込</Button></>}
        </>} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="請求依頼 (受付待ち)" value={requests.filter((r) => r.status === "依頼中").length} unit="件" color="warn" sub={yen(requests.filter((r) => r.status === "依頼中").reduce((a, r) => a + r.amount, 0))} />
        <Kpi label="売掛金残高 (税込)" value={yen(ar)} sub={`${open.length}件`} />
        <Kpi label="期日超過 (滞留債権)" value={overdue.length} unit="件" color="err" sub={yen(overdue.reduce((a, r) => a + r.amount + r.tax - r.received, 0))} />
        <Kpi label="未消込の入金" value={receipts.length} unit="件" color="warn" sub={`配賦済 ${receipts.filter((r) => r.status === "配賦済").length}件 · ${yen(receipts.reduce((a, r) => a + r.amount, 0))}`} />
        <Kpi label="未発行の請求書" value={invoices.filter((r) => r.status === "未発行").length} unit="件" color="teal" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[7fr_5fr]">
        <Card title="請求書" extra={<Segmented size="small" value={st} onChange={(v) => setSt(v as string)} options={["請求依頼", "未入金", "未発行", "入金済", "全て"]} />} styles={{ body: { padding: 0 } }}>
          <Table<Inv> rowKey="id" size="middle" dataSource={list} pagination={{ pageSize: 12, hideOnSinglePage: true }} scroll={{ x: 980 }}
            expandable={{ rowExpandable: (r) => !!(r.note || r.nasPath || r.rejectReason), expandedRowRender: (r) => <div className="text-sm">
              {r.note && <div>依頼内容: {r.note}</div>}{r.nasPath && <div>請求書 NAS: <span className="font-mono">{r.nasPath}</span></div>}{r.rejectReason && <div className="text-err">差戻し理由: {r.rejectReason}</div>}</div> }}
            columns={[
              { title: "請求No.", dataIndex: "code", width: 135, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
              { title: "客先 / 件名", key: "t", ellipsis: true, render: (_, r) => <div><div className="font-medium">{r.customer}</div><Link href={`/orders/${r.orderId}?tab=billing`} className="text-xs">{r.title}</Link></div> },
              { title: "区分 / 依頼者", key: "k", width: 120, render: (_, r) => <div className="text-sm"><div>{r.kind}</div><div className="text-mute">{r.requester ?? ""}</div></div> },
              { title: "請求日", dataIndex: "issueDate", width: 105, render: ymd, sorter: (a, b) => a.issueDate.localeCompare(b.issueDate) },
              { title: "請求額(税込)", key: "a", align: "right", width: 130, render: (_, r) => <Money v={r.amount + r.tax} /> },
              { title: "請求残", key: "r", align: "right", width: 120, render: (_, r) => <Money v={r.amount + r.tax - r.received} /> },
              { title: "状態", key: "s", width: 100, render: (_, r) => <StatusTag s={statusOf(r)} /> },
              { title: "", key: "op", width: 170, render: (_, r) => canMatch && <div className="flex gap-1">
                {r.status === "依頼中" && <>
                  <Button size="small" type="primary" icon={<CheckOutlined />} loading={loading} onClick={() => call("PATCH", `/api/invoices/${r.id}`, { action: "accept" }, { success: "請求依頼を受付しました (未発行)" })}>受付</Button>
                  <Button size="small" danger icon={<RollbackOutlined />} onClick={() => { setReject(r); setReason(""); }}>差戻し</Button>
                </>}
                {r.status === "未発行" && <Popconfirm title="請求書を発行し売上計上しますか?" onConfirm={() => call("POST", `/api/invoices/${r.id}/issue`, undefined, { success: "請求書を発行しました" })}><Button size="small" type="primary">発行</Button></Popconfirm>}
                {["依頼中", "差戻し", "未発行"].includes(r.status) && <Popconfirm title="この請求を取消しますか?" onConfirm={() => call("DELETE", `/api/invoices/${r.id}`, undefined, { success: "取消しました" })}><Button size="small" icon={<DeleteOutlined />} /></Popconfirm>}
              </div> },
            ]} />
        </Card>
        <Card title="未消込の入金 (FBANK)" styles={{ body: { padding: 0 } }}>
          <Table<Rc> rowKey="id" size="middle" dataSource={receipts} pagination={false} locale={{ emptyText: "未消込の入金はありません" }}
            expandable={{ rowExpandable: (r) => r.allocations.length > 0, expandedRowRender: (r) => <div className="text-sm">{r.allocations.map((a) => <div key={a.invoiceId}>→ {invOf(a.invoiceId)?.code} {invOf(a.invoiceId)?.customer} <b className="tnum">{yen(a.amount)}</b></div>)}</div> }}
            columns={[
              { title: "入金日", dataIndex: "receivedDate", width: 100, render: ymd }, { title: "振込依頼人", dataIndex: "payerName", ellipsis: true },
              { title: "金額", dataIndex: "amount", align: "right", width: 120, render: (v) => <Money v={v} /> },
              { title: "状態", dataIndex: "status", width: 80, render: (v) => <StatusTag s={v} /> },
              { title: "", key: "a", width: 150, render: (_, r) => canMatch && <div className="flex gap-1">
                <Button size="small" type={r.status === "未消込" ? "primary" : "default"} icon={<LinkOutlined />} onClick={() => openAlloc(r)}>配賦</Button>
                {r.status === "配賦済" && <Popconfirm title="この配賦で消込を確定しますか? (請求の入金済額を更新します)" onConfirm={() => call("POST", `/api/receipts/${r.id}/allocation`, { action: "confirm" }, { success: "消込を確定しました" })}><Button size="small" type="primary">確定</Button></Popconfirm>}
              </div> },
            ]} />
        </Card>
      </div>

      <Modal open={!!alloc} title="入金の配賦 (候補確認)" width={760} okText="配賦を保存" confirmLoading={loading} onCancel={() => setAlloc(null)}
        okButtonProps={{ disabled: !lines.length || lines.some((l) => !l.invoiceId || !l.amount) || allocated !== alloc?.amount }}
        footer={(orig) => <div className="flex items-center gap-2">
          {alloc?.status === "配賦済" && <Popconfirm title="配賦を取消し、未消込に戻しますか?" onConfirm={async () => { if (await call("POST", `/api/receipts/${alloc.id}/allocation`, { action: "clear" }, { success: "配賦を取消しました" })) setAlloc(null); }}><Button danger className="mr-auto">配賦取消</Button></Popconfirm>}
          <span className="ml-auto" />{orig}</div>}
        onOk={async () => { if (await call("POST", `/api/receipts/${alloc!.id}/allocation`, { action: "save", allocations: lines, noticePath: notice }, { success: "配賦を保存しました。内容を確認して「確定」してください" })) setAlloc(null); }}>
        {alloc && <div className="flex flex-col gap-3">
          <div className="rounded-md bg-bg p-3"><b>{alloc.payerName}</b><div className="text-sub">{ymd(alloc.receivedDate)} · {alloc.method} · 入金額 <b className="tnum text-ink">{yen(alloc.amount)}</b></div></div>
          <Table<Alloc & { i: number }> rowKey="i" size="small" pagination={false} dataSource={lines.map((l, i) => ({ ...l, i }))} columns={[
            { title: "消込対象の請求", key: "inv", render: (_, l) => <Select className="w-full" placeholder="請求書を選択" value={l.invoiceId || undefined} showSearch={{ optionFilterProp: "label" }}
              options={candidates.filter((c) => c.value === l.invoiceId || !lines.some((x) => x.invoiceId === c.value))}
              onChange={(v) => setLines(lines.map((x, k) => (k === l.i ? { invoiceId: v, amount: x.amount || Math.min(candidates.find((c) => c.value === v)?.remain ?? 0, alloc.amount) } : x)))} /> },
            { title: "配賦額", key: "amt", width: 170, render: (_, l) => <InputNumber className="!w-full" min={1} prefix="¥" value={l.amount} formatter={fmt} parser={(v) => Number((v ?? "").replace(/[^\d]/g, ""))}
              onChange={(v) => setLines(lines.map((x, k) => (k === l.i ? { ...x, amount: Number(v ?? 0) } : x)))} /> },
            { title: "", key: "d", width: 44, render: (_, l) => <Button size="small" icon={<DeleteOutlined />} onClick={() => setLines(lines.filter((_, k) => k !== l.i))} /> },
          ]} />
          <div className="flex items-center gap-2">
            <Select className="flex-1" placeholder="+ 請求書を追加 (複数の請求に分けて消込)" value={null} options={candidates.filter((c) => !lines.some((l) => l.invoiceId === c.value))} onChange={addInvoice} showSearch={{ optionFilterProp: "label" }} />
            <span className="text-sm">配賦合計 <b className={`tnum ${allocated === alloc.amount ? "text-ok" : "text-err"}`}>{yen(allocated)}</b> / 未配賦 <b className="tnum">{yen(alloc.amount - allocated)}</b></span>
          </div>
          <Input placeholder="顧客支払通知書 NAS URL (任意)" value={notice} onChange={(e) => setNotice(e.target.value)} />
          <Note>請求残と入金額が一致する請求書を先頭に表示しています。配賦合計を入金額と一致させて保存し、内容を確認してから「確定」で消込します (差額がある請求は「一部入金」)。</Note>
        </div>}
      </Modal>
      <Modal open={!!reject} title={`請求依頼の差戻し — ${reject?.code ?? ""}`} okText="差戻し" okButtonProps={{ danger: true, disabled: !reason.trim() }} confirmLoading={loading} onCancel={() => setReject(null)}
        onOk={async () => { if (await call("PATCH", `/api/invoices/${reject!.id}`, { action: "reject", reason }, { success: "差戻しました" })) setReject(null); }}>
        <Input.TextArea rows={3} placeholder="差戻し理由 (必須)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
      <FormModal open={manual} title="入金入力 (手入力)" loading={loading} onCancel={() => setManual(false)} initial={{ receivedDate: dayjs().format("YYYY-MM-DD"), method: "振込" }}
        fields={[{ name: "receivedDate", label: "入金日", type: "date", required: true }, { name: "method", label: "入金方法", type: "select", options: ["振込", "手形", "でんさい", "相殺", "現金"], required: true },
          { name: "payerName", label: "振込依頼人 / 支払者", required: true, span: 24 }, { name: "amount", label: "入金額", type: "money", required: true }, { name: "note", label: "備考" }]}
        onSubmit={async (v) => { if (await call("POST", "/api/receipts/manual", v, { success: "入金を登録しました。右の一覧から請求書に配賦してください" })) setManual(false); }} />
      <Modal open={imp} title="FBANK 入金明細取込" okText="取込" confirmLoading={loading} onCancel={() => setImp(false)}
        onOk={async () => { if (await call("POST", "/api/receipts/import", { csv }, { success: "入金明細を取り込みました" })) setImp(false); }}>
        <p className="mb-2 text-sm text-sub">FBANK からダウンロードした入金明細 (CSV: 入金日,振込依頼人名,金額) を貼り付けてください。</p>
        <Input.TextArea rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} className="font-mono" />
      </Modal>
    </>
  );
}
