"use client";
import { Steps } from "antd";
import { ymdhm } from "@/lib/format";

type Step = { seq: number; label: string; status: string; actor?: string | null; comment?: string | null; actedAt?: Date | string | null };

export default function ApprovalRoute({ applicant, createdAt, steps }: { applicant?: string | null; createdAt?: Date | string; steps: Step[] }) {
  const cur = steps.findIndex((s) => s.status === "承認待ち" || s.status === "差戻し");
  const items = [
    { title: "申請", content: <span className="text-xs">{applicant}<br />{ymdhm(createdAt)}</span>, status: "finish" as const },
    ...steps.map((s) => ({
      title: s.label,
      status: (s.status === "承認済" ? "finish" : s.status === "差戻し" ? "error" : s.status === "承認待ち" ? "process" : "wait") as "finish" | "error" | "process" | "wait",
      content: (
        <span className="text-xs">
          {s.status}{s.actor ? ` · ${s.actor}` : ""}
          {s.actedAt && <><br />{ymdhm(s.actedAt)}</>}
          {s.comment && <><br /><span className="text-err">「{s.comment}」</span></>}
        </span>
      ),
    })),
  ];
  return <Steps size="small" current={cur < 0 ? items.length - 1 : cur + 1} items={items} />;
}
