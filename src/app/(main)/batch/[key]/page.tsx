import { notFound } from "next/navigation";
import { requireUser } from "@/lib/server/session";
import { batchDef } from "@/lib/batches";
import BatchClient from "./client";

/** データ作成・更新処理 (条件 → 抽出 → 実行 → 結果) */
export default async function BatchPage({ params }: { params: Promise<{ key: string }> }) {
  await requireUser();
  const { key } = await params;
  if (!batchDef(key)) notFound();
  return <BatchClient k={key} />;
}
