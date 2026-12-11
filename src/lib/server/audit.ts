import "server-only";
import { sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import dayjs from "dayjs";

type Exec = typeof db | Tx;

/** 履歴管理(共通): 誰が・いつ・何を変更したか */
export async function writeHistory(x: Exec, tableName: string, recordId: number, action: string, userId: number | null, diff?: Record<string, unknown>) {
  await x.insert(schema.histories).values({ tableName, recordId, action, userId, diff: diff ?? null });
}

/** before/after の差分 (変更された項目のみ) */
export function diffOf(before: Record<string, unknown>, after: Record<string, unknown>) {
  const d: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of Object.keys(after)) {
    if (k === "updatedAt") continue;
    if (String(before[k] ?? "") !== String(after[k] ?? "")) d[k] = { from: before[k] ?? null, to: after[k] ?? null };
  }
  return d;
}

/**
 * 採番: PREFIX + YYMM + 連番4桁 (例: PO-2612-0001)
 * 同一トランザクション内で advisory lock を取り、重複を防ぐ
 */
export async function nextCode(x: Exec, table: "estimates" | "purchase_orders" | "inspections" | "invoices" | "expenses" | "approval_requests" | "deals" | "orders" | "design_requests" | "documents", prefix: string) {
  const ym = dayjs().format("YYMM");
  const head = `${prefix}-${ym}-`;
  await x.execute(sql`select pg_advisory_xact_lock(hashtext(${head}))`);
  const r = await x.execute<{ max: string | null }>(sql`select max(code) as max from ${sql.identifier(table)} where code like ${head + "%"}`);
  const max = r.rows[0]?.max;
  const n = max ? Number(max.slice(head.length)) + 1 : 1;
  return head + String(n).padStart(4, "0");
}

export async function logIntegration(x: Exec, v: { system: string; direction: string; kind: string; status: string; count?: number; message?: string }) {
  await x.insert(schema.integrationLogs).values({ count: 0, ...v });
}
