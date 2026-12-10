"use client";
import { Timeline } from "antd";
import { ymdhm } from "@/lib/format";

type H = { h: { id: number; action: string; diff: Record<string, unknown> | null; createdAt: Date | string }; user: string | null };

const fmt = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  return Object.entries(d).slice(0, 6).map(([k, v]) => {
    if (v && typeof v === "object" && "from" in (v as object)) { const x = v as { from: unknown; to: unknown }; return `${k}: ${x.from ?? "—"} → ${x.to ?? "—"}`; }
    return `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`;
  }).join(" / ");
};

/** 変更履歴 (t_History) */
export default function HistoryList({ rows }: { rows: H[] }) {
  if (!rows.length) return <div className="py-4 text-center text-sm text-mute">履歴はありません</div>;
  return (
    <Timeline items={rows.map((r) => ({
      color: r.h.action === "差戻し" ? "red" : r.h.action === "承認" ? "green" : "blue",
      content: <div><div className="text-sm"><b>{r.h.action}</b> · {r.user ?? "システム"} · <span className="text-mute">{ymdhm(r.h.createdAt)}</span></div><div className="text-xs break-all text-sub">{fmt(r.h.diff)}</div></div>,
    }))} />
  );
}
