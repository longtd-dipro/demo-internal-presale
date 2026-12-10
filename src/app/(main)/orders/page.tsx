import { requireUser } from "@/lib/server/session";
import { alarms, options, orderSummaries } from "@/lib/server/queries";
import OrdersClient from "./client";

/** SC13 受注・工事台帳 一覧 */
export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; deal?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [sums, opts] = await Promise.all([orderSummaries(), options()]);
  const al = await alarms(sums);
  const rows = sums.map((o) => ({ ...o, alerts: [...new Set(al.filter((a) => a.orderId === o.id).map((a) => a.type))] }));
  return <OrdersClient rows={rows} opts={opts} q={sp.q} dealId={sp.deal ? Number(sp.deal) : undefined} />;
}
