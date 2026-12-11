"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, Drawer, Input, Popconfirm, Select, Space, Table, Tabs } from "antd";
import { CheckOutlined, RollbackOutlined } from "@ant-design/icons";
import type { ColumnsType } from "antd/es/table";
import { DL, Money, Note, PageHeader, StatusTag } from "@/components/ui";
import ApprovalRoute from "@/components/domain/ApprovalRoute";
import { useApi } from "@/components/useApi";
import { TARGET_LABEL, type TargetType } from "@/lib/approval-routes";
import { ymd, ymdhm } from "@/lib/format";
import { targetHref } from "@/lib/targets";
import type { ApprovalRow } from "@/lib/server/queries";

export default function ApprovalsClient({ todo, mine, all, tab, openId, userId, role, type: type0 }: { todo: ApprovalRow[]; mine: ApprovalRow[]; all: ApprovalRow[]; tab?: string; openId?: number; userId: number; role: string; type?: string }) {
  const [active, setActive] = useState(tab ?? "todo");
  const [sel, setSel] = useState<ApprovalRow | null>(() => (openId ? all.find((a) => a.id === openId) ?? null : null));
  const [comment, setComment] = useState("");
  const [type, setType] = useState<string | undefined>(type0);
  const [q, setQ] = useState("");
  const { call, loading } = useApi();

  const filter = (rows: ApprovalRow[]) => rows.filter((r) => (!type || r.targetType === type) && (!q || `${r.title}${r.code}${r.applicant}`.includes(q)));
  const current = sel ? all.find((a) => a.id === sel.id) ?? sel : null;
  const canAct = current && current.status === "承認待ち" && current.applicantId !== userId && (role === "admin" || current.currentRoles.split(",").includes(role));

  const [cmp, setCmp] = useState<{ title: string; lines: { label: string; before: number | null; after: number | null; note?: string }[] } | null>(null);
  useEffect(() => {
    setCmp(null);
    if (current) fetch(`/api/approvals/${current.id}/compare`).then((r) => (r.ok ? r.json() : null)).then(setCmp).catch(() => {});
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const isMine = current && current.applicantId === userId && current.status === "承認待ち";
  const cancel = async (action: "withdraw" | "recall") => {
    if (!current) return;
    if (await call("POST", `/api/approvals/${current.id}`, { action }, { success: action === "withdraw" ? "申請を取り下げました" : "申請を取り戻しました (修正して再申請できます)" })) setSel(null);
  };
  const act = async (action: "approve" | "reject") => {
    if (!current) return;
    const r = await call<{ status: string; next?: string }>("POST", `/api/approvals/${current.id}`, { action, comment }, {
      success: action === "approve" ? "承認しました" : "差戻しました",
    });
    if (r) { setComment(""); setSel(null); }
  };

  const cols: ColumnsType<ApprovalRow> = useMemo(() => [
    { title: "申請No.", dataIndex: "code", width: 130, render: (v) => <span className="font-mono text-sm text-sub">{v}</span> },
    { title: "種別", dataIndex: "targetType", width: 110, render: (v: TargetType) => <span className="rounded bg-pri-50 px-1.5 py-0.5 text-xs text-pri">{TARGET_LABEL[v]}</span> },
    { title: "件名", dataIndex: "title", ellipsis: true, render: (v, r) => <div><div className="font-medium">{v}</div><div className="text-xs text-mute">{r.summary}</div></div> },
    { title: "金額", dataIndex: "amount", align: "right", width: 140, sorter: (a, b) => a.amount - b.amount, render: (v) => (v ? <Money v={v} /> : "—") },
    { title: "申請者", dataIndex: "applicant", width: 140, render: (v, r) => <div>{v}<div className="text-xs text-mute">{r.dept}</div></div> },
    { title: "申請日", dataIndex: "createdAt", width: 110, sorter: (a, b) => String(a.createdAt).localeCompare(String(b.createdAt)), render: (v) => ymd(v) },
    { title: "現在", dataIndex: "currentLabel", width: 150, render: (v, r) => <Space size={4}><StatusTag s={r.status} />{r.status === "承認待ち" && <span className="text-xs text-sub">{v}</span>}</Space> },
  ], []);

  const table = (rows: ApprovalRow[]) => (
    <Table rowKey="id" size="middle" columns={cols} dataSource={filter(rows)} pagination={{ pageSize: 15, hideOnSinglePage: true }} rowClassName={() => "row-click"}
      onRow={(r) => ({ onClick: () => setSel(r) })} />
  );

  return (
    <>
      <PageHeader title="承認" sc="SC105" desc="承認依頼の確認・承認・差戻し。承認ルートは部門×金額条件で自動決定されます。" />
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Input.Search placeholder="件名・申請No.・申請者" allowClear className="!w-[280px]" onSearch={setQ} onChange={(e) => !e.target.value && setQ("")} />
          <Select allowClear placeholder="種別" className="w-[160px]" value={type} onChange={setType} options={Object.entries(TARGET_LABEL).map(([value, label]) => ({ value, label }))} />
        </div>
        <Tabs activeKey={active} onChange={setActive} className="px-4" items={[
          { key: "todo", label: `自分宛の承認依頼 (${todo.length})`, children: table(todo) },
          { key: "mine", label: `自分の申請 (${mine.length})`, children: table(mine) },
          { key: "all", label: "承認実績の検索", children: table(all) },
        ]} />
      </Card>

      <Drawer open={!!current} onClose={() => setSel(null)} size={720} title={current && <span>{current.code} <StatusTag s={current.status} /></span>}
        extra={current && <Link href={targetHref(current)}>対象データを開く →</Link>}>
        {current && (
          <div className="flex flex-col gap-5">
            <div>
              <div className="text-xs text-mute">{TARGET_LABEL[current.targetType as TargetType]}</div>
              <h3 className="text-lg font-bold">{current.title}</h3>
            </div>
            <DL cols={1} items={[
              ["内容", current.summary], ["金額", current.amount ? <Money v={current.amount} strong /> : "—"], ["受注No.", current.orderCode ?? "—"],
              ["申請者", `${current.applicant} (${current.dept ?? ""})`], ["申請日時", ymdhm(current.createdAt)],
            ]} />
            <div>
              <div className="mb-3 font-bold">承認ルート</div>
              <ApprovalRoute applicant={current.applicant} createdAt={current.createdAt} steps={current.steps} />
            </div>
            {cmp && cmp.lines.length > 0 && (
              <div>
                <div className="mb-2 font-bold">{cmp.title}</div>
                <Table size="small" rowKey="label" pagination={false} dataSource={cmp.lines} columns={[
                  { title: "項目", dataIndex: "label" },
                  ...(cmp.lines.some((l) => l.before !== null) ? [{ title: cmp.lines[0]?.note ? "定価" : "変更前", dataIndex: "before", align: "right" as const, width: 140, render: (v: number | null) => (v == null ? "—" : <Money v={v} />) }] : []),
                  { title: cmp.lines.some((l) => l.before !== null) ? (cmp.lines[0]?.note ? "仕切" : "変更後") : "金額", dataIndex: "after", align: "right" as const, width: 140,
                    onCell: (r: { before: number | null; after: number | null }) => ({ className: r.before !== null && r.before !== r.after ? "diff" : "" }), render: (v: number | null) => (v == null ? "削除" : <Money v={v} />) },
                ]} />
              </div>
            )}
            {isMine && (
              <div className="flex gap-2">
                <Popconfirm title="申請を取り下げますか? (承認前のみ)" onConfirm={() => cancel("withdraw")}><Button loading={loading}>取り下げ</Button></Popconfirm>
                <Popconfirm title="申請を取り戻して修正しますか?" onConfirm={() => cancel("recall")}><Button loading={loading}>取り戻し</Button></Popconfirm>
              </div>
            )}
            {canAct ? (
              <div className="flex flex-col gap-2 rounded-lg border border-line bg-[#FAFBFD] p-4">
                <b>承認コメント</b>
                <Input.TextArea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="差戻しの場合は理由を入力してください" />
                <div className="flex justify-end gap-2">
                  <Button danger icon={<RollbackOutlined />} loading={loading} onClick={() => act("reject")}>差戻し</Button>
                  <Button type="primary" icon={<CheckOutlined />} loading={loading} onClick={() => act("approve")}>承認する</Button>
                </div>
              </div>
            ) : current.status === "承認待ち" ? (
              <Note>現在のステップ「{current.currentLabel}」の承認者のみ処理できます。{current.applicantId === userId && " (自分の申請は承認できません)"}</Note>
            ) : null}
          </div>
        )}
      </Drawer>
    </>
  );
}
