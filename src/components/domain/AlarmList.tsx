"use client";
import Link from "next/link";
import type { Alarm } from "@/lib/server/queries";

const ICO = { err: "bg-err-bg text-err", warn: "bg-warn-bg text-warn", info: "bg-info-bg text-g2" };

export default function AlarmList({ items, max = 8 }: { items: Alarm[]; max?: number }) {
  if (!items.length) return <div className="p-8 text-center text-mute">アラームはありません</div>;
  return (
    <div className="flex flex-col">
      {items.slice(0, max).map((a, i) => (
        <Link key={i} href={a.href} className="flex items-start gap-2.5 border-b border-line2 px-4 py-2.5 last:border-0 hover:bg-[#FAFBFD]">
          <div className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-sm font-bold ${ICO[a.level]}`}>{a.level === "info" ? "i" : "!"}</div>
          <div className="min-w-0">
            <b className="block text-[14px] font-medium text-ink">{a.type}</b>
            <span className="text-sm text-mute">{a.message}</span>
          </div>
        </Link>
      ))}
      {items.length > max && <div className="px-4 py-2 text-right text-sm text-mute">他 {items.length - max} 件</div>}
    </div>
  );
}
