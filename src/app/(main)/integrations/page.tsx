import { desc } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { PageHeader } from "@/components/ui";
import IntegrationTable from "./table";

/** 外部連携ログ (Galileopt / BtoB / WebEDI / X'sion / FBANK / OneGate / LINE WORKS) */
export default async function IntegrationsPage() {
  await requireAccess("/integrations");
  const rows = await db.select().from(s.integrationLogs).orderBy(desc(s.integrationLogs.createdAt)).limit(300);
  return (
    <>
      <PageHeader title="外部連携ログ" desc="13 の外部システムとの連携実行履歴。プロトタイプでは送受信をシミュレートし、ログのみ記録します。" />
      <IntegrationTable rows={rows} />
    </>
  );
}
