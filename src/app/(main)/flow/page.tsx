import Link from "next/link";
import { Card } from "antd";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/server/session";
import { PageHeader, StatusTag } from "@/components/ui";
import { ymdhm } from "@/lib/format";

const FLOW = [
  ["商談登録", "営業部・SOL営業", "/deals", "SC09"], ["設計依頼", "営業→技術部設計課", "/deals", "SC85"], ["見積作成", "技術部設計課", "/estimates", "SC12"],
  ["受注・契約", "営業部・業務", "/orders", "SC14"], ["着工会議", "技術部設計課", "/meetings", "SC30"], ["実行予算", "技術部設計課", "/orders", "SC15"],
  ["発注・手配", "設計課・業務", "/purchase-orders", "SC33"], ["施工・出面", "技術部・現場", "/attendance", "SC68"], ["検収", "設計課・業務", "/inspections", "SC38"],
  ["竣工・請求", "設計課・業務", "/invoices", "SC88"], ["入金・支払", "業務・総務", "/payments", "SC42"],
];

/** 業務フロー (エンドツーエンド 11 ステップ) */
export default async function FlowPage() {
  await requireUser();
  const logs = await db.execute<{ system: string; kind: string; status: string; created_at: string }>(sql`
    select distinct on (system) system, kind, status, created_at from integration_logs order by system, created_at desc`);
  const counts = await db.execute<{ t: string; c: string }>(sql`
    select 'deals' t, count(*) c from deals union all select 'orders', count(*) from orders where completion = '未成'
    union all select 'pos', count(*) from purchase_orders union all select 'approvals', count(*) from approval_requests where status = '承認待ち'`);
  const C = Object.fromEntries(counts.rows.map((r) => [r.t, Number(r.c)]));
  return (
    <>
      <PageHeader title="業務フロー (エンドツーエンド)" desc="1つの工事のライフサイクル: 引合から入金・支払まで 11 ステップ。各ステップをクリックすると該当画面へ移動します。" />
      <div className="grid grid-cols-3 gap-1.5 md:grid-cols-6 2xl:grid-cols-11">
        {FLOW.map(([t, who, href, sc], i) => (
          <Link key={t} href={href} className="flex min-h-[128px] flex-col gap-1 rounded-lg border border-line bg-white p-2.5 transition hover:-translate-y-0.5 hover:border-pri hover:shadow-[0_4px_14px_rgba(31,81,147,.12)]">
            <div className="brand-gradient grid h-6 w-6 place-items-center rounded-full text-sm font-bold text-white">{i + 1}</div>
            <b className="text-[14px] leading-snug text-ink">{t}</b>
            <div className="text-xs text-mute">{who}</div>
            <div className="mt-auto text-xs text-pri">{sc} →</div>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="現在の状況">
          <div className="grid grid-cols-2 gap-3 text-center">
            {[["商談", C.deals, "/deals"], ["未成工事", C.orders, "/orders"], ["発注伝票", C.pos, "/purchase-orders"], ["承認待ち", C.approvals, "/approvals?tab=all"]].map(([l, v, h]) => (
              <Link key={l as string} href={h as string} className="rounded-lg bg-bg p-3 hover:bg-pri-50"><div className="text-2xl font-bold text-ink">{v}</div><div className="text-sm text-sub">{l}</div></Link>
            ))}
          </div>
        </Card>
        <Card title="並行して動く業務" styles={{ body: { padding: 0 } }}>
          {[["出面 (作業実績)", "現場作業者が日次入力 → 週次で承認", "/attendance"], ["在庫", "購入・払出・棚卸 → 現場原価へ反映", "/inventory"], ["経費精算・仮払", "全社員が申請 → 総務が仕訳・振込", "/expenses"], ["取引先登録・与信", "仮登録 → 与信審査 → 本登録", "/vendors"], ["建物台帳 (SOL)", "竣工10年で更新提案アラート", "/buildings"]].map(([a, b, h]) => (
            <Link key={a} href={h} className="flex gap-2.5 border-b border-line2 px-4 py-2.5 last:border-0 hover:bg-[#FAFBFD]">
              <div className="grid h-6 w-6 place-items-center rounded-md bg-warn-bg text-sm text-warn">↻</div>
              <div><b className="block text-[14px] font-medium text-ink">{a}</b><span className="text-sm text-mute">{b}</span></div>
            </Link>
          ))}
        </Card>
        <Card title="外部システム連携" extra={<Link href="/integrations">ログ →</Link>} styles={{ body: { padding: 0 } }}>
          <table className="w-full text-[14px]"><tbody>
            {logs.rows.map((r) => (
              <tr key={r.system} className="border-b border-line2 last:border-0">
                <td className="px-4 py-2">{r.system}</td><td className="text-sm text-mute">{r.kind}<br />{ymdhm(r.created_at)}</td><td className="pr-4 text-right"><StatusTag s={r.status} /></td>
              </tr>
            ))}
          </tbody></table>
        </Card>
      </div>
    </>
  );
}
