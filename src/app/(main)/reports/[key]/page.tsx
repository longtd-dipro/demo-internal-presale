import { notFound } from "next/navigation";
import { requireUser } from "@/lib/server/session";
import { reportDef } from "@/lib/batches";
import { runReport } from "@/lib/server/report-run";
import dayjs from "dayjs";
import ReportClient from "./client";

/** 出力・帳票 / チェックリスト */
export default async function ReportPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const { key } = await params;
  const def = reportDef(key);
  if (!def) notFound();
  const month = (await searchParams).month ?? dayjs().format("YYYY-MM");
  const rows = await runReport(key, month);
  return <ReportClient k={key} month={month} rows={rows} canConfirm={["admin", "ga_mgr", "ga", "ops", "tech_mgr"].includes(user.role)} />;
}
