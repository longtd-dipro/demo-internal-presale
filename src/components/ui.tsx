"use client";
import Link from "next/link";
import { Tag } from "antd";
import { STATUS_COLOR, yen } from "@/lib/format";

export function PageHeader({ title, desc, sc, extra }: { title: React.ReactNode; desc?: React.ReactNode; sc?: string; extra?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <h1 className="text-[22px] font-bold tracking-wide">
          {title}
          {sc && <span className="ml-2 rounded border border-line bg-white px-1.5 py-px align-middle text-xs font-normal text-mute">{sc}</span>}
        </h1>
        {desc && <div className="mt-0.5 text-[14px] text-sub">{desc}</div>}
      </div>
      {extra && <div className="ml-auto flex flex-wrap gap-2">{extra}</div>}
    </div>
  );
}

export function StatusTag({ s }: { s?: string | null }) {
  if (!s) return null;
  return <Tag color={STATUS_COLOR[s] ?? "default"} variant="filled" className="!mr-0">{s}</Tag>;
}

const BAR: Record<string, string> = { pri: "bg-pri", warn: "bg-warn", ok: "bg-ok", err: "bg-err", teal: "bg-g2" };

export function Kpi({ label, value, unit, sub, color = "pri", href }: { label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode; color?: keyof typeof BAR; href?: string }) {
  const body = (
    <div className={`relative overflow-hidden rounded-lg border border-line bg-white px-4 py-3.5 ${href ? "cursor-pointer transition hover:border-pri-100 hover:shadow-[0_2px_10px_rgba(31,81,147,.07)]" : ""}`}>
      <div className={`absolute inset-y-0 left-0 w-[3px] ${BAR[color]}`} />
      <div className="text-sm text-sub">{label}</div>
      <div className="mt-1.5 text-[26px] leading-tight font-bold tnum">
        {value}
        {unit && <small className="ml-1 text-[14px] font-medium text-sub">{unit}</small>}
      </div>
      {sub && <div className="mt-1 text-sm text-sub">{sub}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Money({ v, strong }: { v: number | null | undefined; strong?: boolean }) {
  return <span className={`tnum whitespace-nowrap ${strong ? "font-bold" : ""}`}>{yen(v ?? 0)}</span>;
}

export function Progress({ value, tone }: { value: number; tone?: "warn" | "err" }) {
  const c = tone === "err" ? "bg-err" : tone === "warn" ? "bg-[#D99A2B]" : "bg-pri";
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 min-w-[70px] flex-1 overflow-hidden rounded bg-[#EDF1F6]"><i className={`block h-full rounded ${c}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
      <span className="w-10 text-right text-xs text-sub tnum">{Math.round(value)}%</span>
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "err" }) {
  const cls = tone === "warn" ? "bg-warn-bg border-[#F2D9A8] text-[#7A5410]" : tone === "err" ? "bg-err-bg border-[#F3C5BE] text-[#8E2A1E]" : "bg-info-bg border-l-g2 text-sub";
  return <div className={`rounded-md border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

export function DL({ items, cols = 2 }: { items: [string, React.ReactNode][]; cols?: number }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 text-[14px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
      {items.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[120px_1fr] gap-3">
          <dt className="text-sub">{k}</dt>
          <dd className="font-medium break-all">{v ?? ""}</dd>
        </div>
      ))}
    </dl>
  );
}
