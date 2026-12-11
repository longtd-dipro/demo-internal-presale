import { Card } from "antd";
import { sql } from "drizzle-orm";
import dayjs from "dayjs";
import { db } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { orderSummaries } from "@/lib/server/queries";
import { Kpi, PageHeader } from "@/components/ui";
import BarChart from "@/components/BarChart";
import ProfitTable from "./table";
import { oku, pct } from "@/lib/format";

/** SC06 受注利益ダッシュボード (経営層・部門管理者) */
export default async function ProfitDashboard() {
  await requireAccess("/dashboard/profit");
  const sums = await orderSummaries();
  const sales = await db.execute<{ ym: string; amt: string }>(sql`
    select to_char(issue_date, 'YYYY-MM') ym, sum(amount) amt from invoices where status in ('発行済','一部入金','入金済') and issue_date >= ${dayjs().subtract(11, "month").startOf("month").format("YYYY-MM-DD")} group by 1`);
  const months = Array.from({ length: 12 }, (_, i) => dayjs().subtract(11 - i, "month").format("YYYY-MM"));
  const m = new Map(sales.rows.map((r) => [r.ym, Number(r.amt)]));
  const contract = sums.reduce((a, o) => a + o.contractAmount, 0), budget = sums.reduce((a, o) => a + (o.budget || o.orderBudget), 0);
  const cost = sums.reduce((a, o) => a + o.cost, 0), billed = sums.reduce((a, o) => a + o.billed, 0);
  // 出来高ベースの見込粗利: 受注金額×進捗 − 原価実績
  const earned = sums.reduce((a, o) => a + (o.contractAmount * o.progress) / 100, 0);
  return (
    <>
      <PageHeader title="受注利益ダッシュボード" sc="SC06" desc="全社の受注・予定粗利・原価実績・売上計上。工事ごとの利益見通しを確認できます。" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Kpi label="受注残 (未成工事)" value={oku(sums.filter((o) => o.completion === "未成").reduce((a, o) => a + o.contractAmount, 0))} unit="億円" />
        <Kpi label="予定粗利 (実行予算ベース)" value={oku(contract - budget)} unit="億円" color="ok" sub={`粗利率 ${pct((contract - budget) / contract)}`} />
        <Kpi label="出来高 (進捗ベース)" value={oku(earned)} unit="億円" color="teal" />
        <Kpi label="原価実績" value={oku(cost)} unit="億円" color="warn" sub={`出来高比 ${pct(cost / earned)}`} />
        <Kpi label="売上計上 (請求発行)" value={oku(billed)} unit="億円" color="pri" sub={`受注比 ${pct(billed / contract)}`} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[5fr_7fr]">
        <Card title="月別 売上計上 (請求発行額・税抜)" extra={<span className="text-xs text-mute">直近12ヶ月 · 百万円</span>}>
          <BarChart data={months.map((ym) => ({ label: dayjs(ym + "-01").format("M月"), value: (m.get(ym) ?? 0) / 1_000_000 }))} />
        </Card>
        <Card title="工事別 利益見通し" styles={{ body: { padding: 0 } }}><ProfitTable rows={sums} /></Card>
      </div>
    </>
  );
}
