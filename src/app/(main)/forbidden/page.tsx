import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="rounded-lg border border-line bg-white p-12 text-center">
      <div className="text-5xl">🔒</div>
      <h1 className="mt-4 text-xl font-bold">この画面を表示する権限がありません</h1>
      <p className="mt-2 text-sub">権限設定はシステム管理者・総務課長が変更できます。</p>
      <Link href="/" className="mt-6 inline-block text-pri">ホームへ戻る</Link>
    </div>
  );
}
