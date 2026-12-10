"use client";
import Link from "next/link";
import { StatusTag } from "@/components/ui";
import { yen, ymd } from "@/lib/format";
import { TARGET_LABEL, type TargetType } from "@/lib/approval-routes";

type Row = { id: number; code: string; targetType: string; title: string; amount: number; applicant: string | null; createdAt: Date | string; status: string; currentLabel?: string | null };

export default function ApprovalMiniList({ rows, mine }: { rows: Row[]; mine?: boolean }) {
  if (!rows.length) return <div className="p-8 text-center text-mute">{mine ? "申請中のものはありません" : "承認依頼はありません"}</div>;
  return (
    <div className="flex flex-col">
      {rows.map((r) => (
        <Link key={r.id} href={`/approvals?id=${r.id}`} className="flex items-center gap-3 border-b border-line2 px-4 py-2.5 last:border-0 hover:bg-[#FAFBFD]">
          <span className="w-[78px] shrink-0 rounded bg-pri-50 px-1.5 py-0.5 text-center text-xs text-pri">{TARGET_LABEL[r.targetType as TargetType] ?? r.targetType}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-medium text-ink">{r.title}</div>
            <div className="text-xs text-mute">{r.code} · {mine ? r.currentLabel : r.applicant} · {ymd(r.createdAt)}</div>
          </div>
          {r.amount > 0 && <span className="text-sm text-sub tnum">{yen(r.amount)}</span>}
          <StatusTag s={r.status} />
        </Link>
      ))}
    </div>
  );
}
