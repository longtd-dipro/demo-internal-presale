"use client";
import { Button, DatePicker, Input, InputNumber, Select, Table } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { yen } from "@/lib/format";

export type LineCol<T> = {
  key: keyof T & string;
  title: string;
  type?: "text" | "number" | "money" | "select" | "date";
  options?: { label: string; value: string | number }[];
  width?: number;
  computed?: (row: T) => number; // 表示専用の計算列 (金額 = 数量×単価 など)
};

/** 明細行の編集テーブル (実行予算・発注・見積・経費で共通) */
export default function LineItems<T extends Record<string, unknown>>({ rows, onChange, cols, blank, readOnly, compare }: {
  rows: T[]; onChange: (rows: T[]) => void; cols: LineCol<T>[]; blank: () => T; readOnly?: boolean;
  compare?: (row: T, i: number) => string | undefined; // 前版との差異セルのハイライト用
}) {
  const set = (i: number, k: keyof T, v: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const columns = [
    { title: "#", key: "_i", width: 44, render: (_: unknown, __: T, i: number) => <span className="text-mute">{i + 1}</span> },
    ...cols.map((c) => ({
      title: c.title, key: c.key, width: c.width, align: (c.type === "money" || c.type === "number" || c.computed ? "right" : "left") as "right" | "left",
      onCell: (r: T, i?: number) => ({ className: compare?.(r, i ?? 0) === c.key ? "diff" : !readOnly && !c.computed ? "!bg-[#FFFDF5]" : "" }),
      render: (_: unknown, r: T, i: number) => {
        const v = r[c.key];
        if (c.computed) return <span className="font-medium tnum">{yen(c.computed(r))}</span>;
        if (readOnly) {
          if (c.type === "money") return <span className="tnum">{yen(Number(v))}</span>;
          if (c.type === "select") return c.options?.find((o) => o.value === v)?.label ?? (v as string) ?? "";
          return <span className="tnum">{(v as string) ?? ""}</span>;
        }
        switch (c.type) {
          case "money":
            return <InputNumber size="small" variant="borderless" className="!w-full" min={0} value={Number(v) || 0} onChange={(x) => set(i, c.key, x ?? 0)}
              formatter={(x) => `${x}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")} parser={(x) => Number((x ?? "").replace(/[^\d]/g, "")) as unknown as 0} />;
          case "number":
            return <InputNumber size="small" variant="borderless" className="!w-full" min={0} value={Number(v) || 0} onChange={(x) => set(i, c.key, x ?? 0)} />;
          case "select":
            return <Select size="small" variant="borderless" className="w-full" showSearch={{ optionFilterProp: "label" }} allowClear options={c.options} value={(v as string) ?? undefined} onChange={(x) => set(i, c.key, x ?? null)} />;
          case "date":
            return <DatePicker size="small" variant="borderless" value={v ? dayjs(v as string) : null} onChange={(d) => set(i, c.key, d ? d.format("YYYY-MM-DD") : null)} />;
          default:
            return <Input size="small" variant="borderless" value={(v as string) ?? ""} onChange={(e) => set(i, c.key, e.target.value)} />;
        }
      },
    })),
    ...(readOnly ? [] : [{
      title: "", key: "_del", width: 44,
      render: (_: unknown, __: T, i: number) => <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => onChange(rows.filter((_, j) => j !== i))} />,
    }]),
  ];
  return (
    <div>
      <Table<T> size="small" rowKey="__k" columns={columns} dataSource={rows.map((r, i) => ({ ...r, __k: i }))} pagination={false} scroll={{ x: 900 }} bordered />
      {!readOnly && <Button className="!mt-2" icon={<PlusOutlined />} onClick={() => onChange([...rows, blank()])}>行を追加</Button>}
    </div>
  );
}
