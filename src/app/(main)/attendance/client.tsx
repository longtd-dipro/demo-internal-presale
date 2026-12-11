"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { App, Button, Card, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Table, Tag } from "antd";
import { LeftOutlined, PlusOutlined, RightOutlined, SaveOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { Kpi, Note, PageHeader, StatusTag } from "@/components/ui";
import { useApi } from "@/components/useApi";
import type { Options } from "@/lib/server/queries";

type Cell = { id?: number; orderId: number; workDate: string; hours: number; overtime: number; status: string };
const W = ["月", "火", "水", "木", "金", "土", "日"];

export default function AttendanceClient({ days, rows, opts, empId, canProxy }: { days: string[]; rows: Cell[]; opts: Options; empId: number; canProxy: boolean }) {
  const router = useRouter();
  const { call, loading } = useApi();
  const { message } = App.useApp();
  const [mode, setMode] = useState<"hours" | "overtime">("hours");
  const [cells, setCells] = useState<Cell[]>(rows);
  const [orders, setOrders] = useState<number[]>(() => [...new Set(rows.map((r) => r.orderId))]);
  const [add, setAdd] = useState<number | undefined>();
  const [imp, setImp] = useState(false);
  const [csv, setCsv] = useState(`作業日,受注No.,定時(h),残業(h)\n${days[0]},${opts.openOrders[0]?.label.split(" ")[0] ?? ""},8,0\n${days[1]},${opts.openOrders[0]?.label.split(" ")[0] ?? ""},7.5,1`);
  /** CSV / Excel (作業日,受注No.,定時,残業) を取り込み → 保存 */
  const importCsv = async () => {
    const cells = csv.split(/\r?\n/).map((l) => l.split(/[,\t]/).map((x) => x.trim())).filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c[0])).map((c) => {
      const o = opts.orders.find((x) => x.label.startsWith(c[1] + " "));
      return o ? { orderId: o.value, workDate: c[0], hours: Number(c[2]) || 0, overtime: Number(c[3]) || 0 } : null;
    });
    if (cells.some((c) => !c)) { message.error("受注No. が見つからない行があります"); return; }
    if (await call("PUT", "/api/attendance", { employeeId: empId, cells }, { success: `${cells.length} 件を取り込みました` })) setImp(false);
  };
  const [src, setSrc] = useState(rows);
  if (src !== rows) { setSrc(rows); setCells(rows); setOrders((os) => [...new Set([...os, ...rows.map((r) => r.orderId)])]); } // 保存後のサーバー値を反映

  const get = (o: number, d: string) => cells.find((c) => c.orderId === o && c.workDate === d);
  const locked = (c?: Cell) => !!c && c.status !== "下書き";
  const setVal = (o: number, d: string, v: number) => setCells((cs) => {
    const ex = cs.find((c) => c.orderId === o && c.workDate === d);
    if (ex) return cs.map((c) => (c === ex ? { ...c, [mode]: v } : c));
    return [...cs, { orderId: o, workDate: d, hours: mode === "hours" ? v : 0, overtime: mode === "overtime" ? v : 0, status: "下書き" }];
  });
  const dayTotal = (d: string) => cells.filter((c) => c.workDate === d).reduce((a, c) => a + c.hours + c.overtime, 0);
  const total = cells.reduce((a, c) => a + c.hours, 0), ot = cells.reduce((a, c) => a + c.overtime, 0);
  const drafts = rows.filter((r) => r.status === "下書き" && r.id);
  const orderLabel = useMemo(() => new Map(opts.orders.map((o) => [o.value, o.label])), [opts]);
  const week = (n: number) => router.push(`/attendance?week=${dayjs(days[0]).add(n * 7, "day").format("YYYY-MM-DD")}${canProxy ? `&emp=${empId}` : ""}`);

  const save = () => call("PUT", "/api/attendance", { employeeId: empId, cells: cells.filter((c) => !locked(c)).map(({ orderId, workDate, hours, overtime }) => ({ orderId, workDate, hours, overtime })) }, { success: "出面を保存しました" });

  return (
    <>
      <PageHeader title="出面入力" sc="SC68" desc="現場ごとの作業時間を日次で入力し、週単位で承認申請します。承認後の工数は労務費として原価に反映されます。" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="今週の定時" value={total} unit="h" />
        <Kpi label="今週の残業" value={ot} unit="h" color={ot > 15 ? "err" : "warn"} sub={ot > 15 ? "36協定の上限に注意" : ""} />
        <Kpi label="現場数" value={orders.length} unit="件" color="teal" />
        <Kpi label="申請可能 (下書き)" value={drafts.length} unit="件" color="ok" />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line2 bg-[#FCFDFE] px-4 py-3">
          <Button icon={<LeftOutlined />} onClick={() => week(-1)} />
          <b className="px-1">{dayjs(days[0]).format("YYYY/MM/DD")} 〜 {dayjs(days[6]).format("MM/DD")}</b>
          <Button icon={<RightOutlined />} onClick={() => week(1)} />
          <Button onClick={() => router.push("/attendance")}>今週</Button>
          {canProxy && <Select className="w-[180px]" value={empId} onChange={(v) => router.push(`/attendance?week=${days[0]}&emp=${v}`)} options={opts.employees.filter((e) => e.role.startsWith("tech"))} />}
          <Segmented value={mode} onChange={(v) => setMode(v as "hours" | "overtime")} options={[{ label: "定時", value: "hours" }, { label: "残業", value: "overtime" }]} />
          <div className="ml-auto flex flex-wrap gap-2">
            <Button onClick={() => setImp(true)}>CSV / Excel 取込</Button>
            <Button onClick={() => router.push("/approvals?tab=mine&type=attendance")}>申請一覧</Button>
            <Button onClick={() => router.push("/reports/site_attendance")}>現場出面一覧</Button>
            <Button icon={<SaveOutlined />} loading={loading} onClick={save}>保存</Button>
            <Popconfirm title={`下書き ${drafts.length}件を承認申請しますか?`} description="保存してから申請してください" disabled={!drafts.length}
              onConfirm={() => call("POST", "/api/submit", { type: "attendance", ids: drafts.map((d) => d.id) }, { success: "承認申請しました" })}>
              <Button type="primary" icon={<SendOutlined />} disabled={!drafts.length}>週次 承認申請</Button>
            </Popconfirm>
          </div>
        </div>
        <Table rowKey="o" size="middle" pagination={false} dataSource={orders.map((o) => ({ o }))} scroll={{ x: 1100 }}
          columns={[
            { title: "工事", key: "n", width: 300, render: (_, r) => <span className="text-sm font-medium">{orderLabel.get(r.o)}</span> },
            ...days.map((d, i) => ({
              title: <div className={`text-center ${i >= 5 ? "text-err" : ""}`}>{dayjs(d).format("M/D")} {W[i]}</div>, key: d, width: 96,
              render: (_: unknown, r: { o: number }) => {
                const c = get(r.o, d);
                return <div className="flex items-center gap-1">
                  <InputNumber size="small" min={0} max={24} step={0.5} className="!w-[64px]" value={c?.[mode] || null} disabled={locked(c)} onChange={(v) => setVal(r.o, d, v ?? 0)} />
                  {c && c.status !== "下書き" && <Tag className="!m-0 !px-1 !text-sm" color={c.status === "承認済" ? "success" : "warning"}>{c.status === "承認済" ? "済" : "申"}</Tag>}
                </div>;
              },
            })),
            { title: "計", key: "t", width: 70, align: "right" as const, render: (_: unknown, r: { o: number }) => <b className="tnum">{cells.filter((c) => c.orderId === r.o).reduce((a, c) => a + c[mode], 0)}</b> },
          ]}
          summary={() => <Table.Summary.Row><Table.Summary.Cell index={0}>日計 (定時+残業)</Table.Summary.Cell>{days.map((d, i) => <Table.Summary.Cell key={d} index={i + 1}><span className={dayTotal(d) > 12 ? "text-err" : ""}>{dayTotal(d) || ""}</span></Table.Summary.Cell>)}<Table.Summary.Cell index={8} align="right">{total + ot}</Table.Summary.Cell></Table.Summary.Row>} />
        <div className="flex items-center gap-2 border-t border-line2 px-4 py-3">
          <Select className="w-[420px]" placeholder="現場を追加" showSearch={{ optionFilterProp: "label" }} value={add} onChange={setAdd} options={opts.openOrders.filter((o) => !orders.includes(o.value))} />
          <Button icon={<PlusOutlined />} disabled={!add} onClick={() => { setOrders([...orders, add!]); setAdd(undefined); }}>追加</Button>
          <span className="ml-auto flex gap-2 text-xs text-mute">凡例: <StatusTag s="承認待ち" /> <StatusTag s="承認済" /> は編集不可</span>
        </div>
      </Card>
      <Note>X&apos;sion (勤怠) の打刻データと日次で突合します。月締め後の出面は編集できません (魚拓として保持)。</Note>
      <Modal open={imp} title="出面 CSV / Excel 取込" okText="取込" confirmLoading={loading} onCancel={() => setImp(false)} onOk={importCsv} width={680}>
        <p className="mb-2 text-sub">X&apos;sion から出力した CSV、または Excel の表 (作業日・受注No.・定時・残業) を貼り付けてください。</p>
        <Input.TextArea rows={8} className="font-mono" value={csv} onChange={(e) => setCsv(e.target.value)} />
      </Modal>
    </>
  );
}
