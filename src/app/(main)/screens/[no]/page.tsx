import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "antd";
import { requireUser } from "@/lib/server/session";
import { NAV, ROUTE, SCREENS, VIEW } from "@/lib/nav";
import { Note, PageHeader } from "@/components/ui";

/** 画面No. の基本設計書情報 (未実装画面: 機能一覧のみ表示) */
export default async function ScreenSpec({ params }: { params: Promise<{ no: string }> }) {
  await requireUser();
  const no = Number((await params).no);
  const sc = SCREENS[no];
  if (!sc) notFound();
  const group = NAV.find((g) => g.items?.some((i) => i.no === no));
  const rep = typeof VIEW[no] === "number" ? (VIEW[no] as number) : undefined; // 同型の代表画面
  const repRoute = rep ? ROUTE[rep] : undefined;
  return (
    <>
      <PageHeader title={sc.name} sc={`No.${no}`} desc={`${group?.label ?? ""} ／ ${sc.type}`}
        extra={ROUTE[no] && <Link href={ROUTE[no]}>実装画面を開く →</Link>} />
      {ROUTE[no] ? <Note>この画面はプロトタイプで実装済みです。右上の「実装画面を開く」から操作できます。</Note>
        : <Note tone="warn">この画面はプロトタイプでは未実装です。基本設計書 (レイアウト一覧・機能一覧) に定義された内容を表示しています。</Note>}
      <div className="grid gap-4 xl:grid-cols-[4fr_8fr]">
        <Card title="画面概要">
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2.5 text-[15px]">
            <dt className="text-sub">画面No.</dt><dd className="font-medium">No.{no}</dd>
            <dt className="text-sub">画面名</dt><dd className="font-medium">{sc.name}</dd>
            <dt className="text-sub">分類</dt><dd className="font-medium">{group?.label}</dd>
            <dt className="text-sub">画面種別</dt><dd className="font-medium">{sc.type}</dd>
            <dt className="text-sub">設計書の説明</dt><dd className="font-medium">{sc.desc}</dd>
            {rep && <><dt className="text-sub">同型の画面</dt><dd className="font-medium">
              {repRoute ? <Link href={repRoute}>No.{rep} {SCREENS[rep]?.name} →</Link> : <Link href={`/screens/${rep}`}>No.{rep} {SCREENS[rep]?.name} →</Link>}
            </dd></>}
          </dl>
        </Card>
        <Card title={`設計書の機能 (${sc.features.length})`} styles={{ body: { padding: 0 } }}>
          <ol className="grid sm:grid-cols-2">
            {sc.features.map((f, i) => (
              <li key={i} className="flex items-start gap-2.5 border-b border-line2 px-4 py-2.5 text-[15px] odd:sm:border-r">
                <span className="brand-gradient grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm font-bold text-white">{i + 1}</span>
                <span className="pt-0.5">{f}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
