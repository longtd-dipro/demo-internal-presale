"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Drawer, Segmented, Space, Steps } from "antd";
import { CheckOutlined, EditOutlined, RollbackOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import CrudTable from "@/components/CrudTable";
import FormModal, { type Field } from "@/components/FormModal";
import Comments from "@/components/domain/Comments";
import { DL, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { ymd } from "@/lib/format";
import type { Options } from "@/lib/server/queries";

type Row = { id: number; code: string; title: string; dealId: number | null; deal: string | null; dealCode: string | null; requester: string | null; requesterId: number | null; assignee: string | null; assigneeId: number | null; requestDate: string; dueDate: string | null; status: string; content: string | null; result: string | null; nasPath: string | null; acceptedAt: string | Date | null };
const FLOW = ["依頼中", "受付", "作成中", "確認待ち", "完了"];
const FLOW_LABEL = ["依頼 (営業)", "受付・担当割当 (設計)", "対応中 (設計)", "結果返却 → 確認 (営業)", "受領・完了"];

export default function DesignsClient({ rows, opts, openId, userId }: { rows: Row[]; opts: Options; openId?: number; userId: number }) {
  const { call, loading } = useApi();
  const [step, setStep] = useState<"受付" | "確認待ち" | null>(null);
  const [st, setSt] = useState("全て");
  const [sel, setSel] = useState<number | null>(openId ?? null);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  useEffect(() => { if (openId) setSel(openId); }, [openId]);
  const cur = rows.find((r) => r.id === sel);
  const fields: Field[] = useMemo(() => [
    { name: "title", label: "件名", required: true, span: 24 }, { name: "dealId", label: "商談", type: "select", options: opts.deals },
    { name: "assigneeId", label: "設計担当 (技術部)", type: "select", options: opts.employees.filter((e) => e.role.startsWith("tech")) },
    { name: "requestDate", label: "依頼日", type: "date", required: true }, { name: "dueDate", label: "希望回答日", type: "date" },
    { name: "content", label: "依頼内容 (設計・積算範囲、添付資料)", type: "textarea", span: 24 },
  ], [opts]);
  const setStatus = (status: string, msg: string) => call("PATCH", `/api/crud/designs/${cur!.id}`, { status }, { success: msg });
  const list = rows.filter((r) => st === "全て" || r.status === st);
  return (
    <>
      <PageHeader title="設計依頼書" sc="SC84・85" desc="営業 → 技術部設計課への設計・積算依頼。依頼 → 設計が受付・担当割当 → 対応 → 結果返却 (成果物 NAS Path) → 営業が受領して完了 (または差戻し)。" />
      <CrudTable<Row> entity="designs" label="設計依頼" rows={list} fields={fields} canEdit={false} searchKeys={["code", "title", "deal", "assignee"]}
        toolbar={<><Segmented value={st} onChange={(v) => setSt(v as string)} options={["全て", ...FLOW]} /><Button type="primary" onClick={() => setEdit("new")}>新規依頼</Button></>}
        detailHref={(r) => `/designs?id=${r.id}`}
        columns={[
          { title: "番号", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
          { title: "件名", dataIndex: "title", render: (v, r) => <a onClick={(e) => { e.preventDefault(); setSel(r.id); }} className="font-medium">{v}</a> },
          { title: "商談", dataIndex: "dealCode", width: 120 }, { title: "依頼者", dataIndex: "requester", width: 100 }, { title: "設計担当", dataIndex: "assignee", width: 100 },
          { title: "依頼日", dataIndex: "requestDate", width: 110, render: ymd }, { title: "期限", dataIndex: "dueDate", width: 110, render: (v) => <span className={v && dayjs(v).isBefore(dayjs()) ? "text-err" : ""}>{ymd(v)}</span> },
          { title: "状態", dataIndex: "status", width: 100, render: (v) => <StatusTag s={v} /> },
        ]} />
      <Drawer open={!!cur} onClose={() => setSel(null)} size={720} title={cur && <span>{cur.code} <StatusTag s={cur.status} /></span>}
        extra={cur && <Space>
          <Button icon={<EditOutlined />} onClick={() => setEdit(cur)}>修正</Button>
          {cur.status === "依頼中" && <Button type="primary" onClick={() => setStep("受付")}>受付・担当割当</Button>}
          {cur.status === "受付" && <Button onClick={() => setStatus("作成中", "対応を開始しました")}>対応開始</Button>}
          {cur.status === "作成中" && <Button type="primary" onClick={() => setStep("確認待ち")}>結果を返却</Button>}
          {cur.status === "確認待ち" && <>
            <Button danger icon={<RollbackOutlined />} loading={loading} onClick={() => setStatus("作成中", "差戻しました")}>差戻し</Button>
            <Button type="primary" icon={<CheckOutlined />} loading={loading} onClick={() => setStatus("完了", "受領しました")}>受領して完了{cur.requesterId !== userId && " (依頼者)"}</Button>
          </>}
        </Space>}>
        {cur && <div className="flex flex-col gap-5">
          <Steps size="small" current={FLOW.indexOf(cur.status)} items={FLOW_LABEL.map((t) => ({ title: t }))} />
          <h3 className="text-lg font-bold">{cur.title}</h3>
          <DL cols={1} items={[["商談", cur.dealId ? <Link key="d" href={`/deals/${cur.dealId}`}>{cur.dealCode} {cur.deal}</Link> : "—"], ["依頼者", cur.requester], ["設計担当", cur.assignee], ["依頼日", ymd(cur.requestDate)], ["期限", ymd(cur.dueDate)],
            ["受付日時", cur.acceptedAt ? dayjs(cur.acceptedAt).format("YYYY/MM/DD HH:mm") : "—"],
            ["依頼内容", <span key="c" className="whitespace-pre-wrap">{cur.content}</span>], ["対応結果", <span key="r" className="whitespace-pre-wrap">{cur.result ?? "—"}</span>],
            ["成果物 NAS Path", cur.nasPath ? <span key="n" className="font-mono text-sm">{cur.nasPath}</span> : "—"]]} />
          <div><div className="mb-2 font-bold">コメント</div><Comments type="design" id={cur.id} /></div>
        </div>}
      </Drawer>
      <FormModal open={step === "受付" && !!cur} title="受付・設計担当の割当" loading={loading} onCancel={() => setStep(null)} initial={{ assigneeId: cur?.assigneeId, dueDate: cur?.dueDate }}
        fields={[{ name: "assigneeId", label: "設計担当者", type: "select", options: opts.employees.filter((e) => e.role.startsWith("tech")), required: true }, { name: "dueDate", label: "回答予定日", type: "date" }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/crud/designs/${cur!.id}`, { ...v, status: "受付" }, { success: "受付しました" })) setStep(null); }} />
      <FormModal open={step === "確認待ち" && !!cur} title="対応結果の登録・返却" loading={loading} onCancel={() => setStep(null)} initial={{ result: cur?.result, nasPath: cur?.nasPath }}
        fields={[{ name: "result", label: "対応結果 (営業への回答)", type: "textarea", required: true, span: 24 }, { name: "nasPath", label: "成果物 NAS Path (図面・積算書)", span: 24, placeholder: "\\\\nas01\\設計\\..." }]}
        onSubmit={async (v) => { if (await call("PATCH", `/api/crud/designs/${cur!.id}`, { ...v, status: "確認待ち" }, { success: "営業へ返却しました" })) setStep(null); }} />
      <FormModal open={edit !== null} title={edit === "new" ? "設計依頼 新規" : "設計依頼の修正"} fields={fields} loading={loading} onCancel={() => setEdit(null)}
        initial={edit === "new" ? { requestDate: dayjs().format("YYYY-MM-DD"), dueDate: dayjs().add(14, "day").format("YYYY-MM-DD"), status: "依頼中" } : (edit as Record<string, unknown>) ?? undefined}
        onSubmit={async (v) => { const r = edit === "new" ? await call<{ id: number }>("POST", "/api/crud/designs", { ...v, status: "依頼中" }, { success: "登録しました" }) : await call("PATCH", `/api/crud/designs/${(edit as Row).id}`, v, { success: "保存しました" }); if (r) setEdit(null); }} />
    </>
  );
}
