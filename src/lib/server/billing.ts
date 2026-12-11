import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import dayjs from "dayjs";
import { z } from "zod";
import { db, schema as s, type Tx } from "@/db";
import type { Role } from "@/lib/permissions";
import { ApiError } from "./api";

type Exec = typeof db | Tx;

/** 請求書 / 請求依頼 の入力 */
export const InvoiceBody = z.object({
  orderId: z.number().int().positive(), title: z.string().trim().min(1).max(200), issueDate: z.string(), dueDate: z.string(), amount: z.number().int().positive(),
  kind: z.enum(["出来高請求", "完工請求"]).default("出来高請求"),
  nasPath: z.string().trim().max(300).nullish().transform((v) => v || null),
  note: z.string().trim().max(2000).nullish().transform((v) => v || null),
});

/** 業務 (請求受付・発行・入金消込・売上月締) を行う権限グループ */
export const BILLING_OPS: Role[] = ["admin", "ops", "ga_mgr", "ga"];
export const isBillingOps = (role: Role) => BILLING_OPS.includes(role);

/** 売上計上済 (発行以降) の請求状態 */
export const ISSUED = ["発行済", "一部入金", "入金済"];

/** 売上月締済の月かどうか (締め済の月には請求日を置けない) */
export async function assertMonthOpen(x: Exec, date: string, what = "請求日") {
  const month = dayjs(date).format("YYYY-MM");
  const c = await x.query.salesClosings.findFirst({ where: eq(s.salesClosings.month, month) });
  if (c) throw new ApiError(409, `${month} は売上月締済のため、${what}をこの月にできません`);
}

/** 受注ごとの請求累計 (差戻しを除く、指定の請求は除外) */
export async function billedTotal(x: Exec, orderId: number, exceptId?: number) {
  const where = [eq(s.invoices.orderId, orderId), ne(s.invoices.status, "差戻し")];
  if (exceptId) where.push(ne(s.invoices.id, exceptId));
  const r = await x.select({ sum: sql<string>`coalesce(sum(${s.invoices.amount}),0)` }).from(s.invoices).where(and(...where));
  return Number(r[0].sum);
}

/**
 * 請求ごとの「配賦可能な残額」(税込) = 請求額 - 入金済 - 他の入金で配賦中 (未確定) の額
 */
export async function invoiceRemains(x: Exec, invoiceIds: number[], exceptReceiptId?: number) {
  if (!invoiceIds.length) return new Map<number, number>();
  const invs = await x.select().from(s.invoices).where(inArray(s.invoices.id, invoiceIds));
  const pending = await x.execute<{ invoice_id: number; amt: string }>(sql`
    select a.invoice_id, sum(a.amount) amt from receipt_allocations a join receipts r on r.id = a.receipt_id
    where r.status = '配賦済' and a.invoice_id in ${invoiceIds} ${exceptReceiptId ? sql`and r.id <> ${exceptReceiptId}` : sql``} group by a.invoice_id`);
  const P = new Map(pending.rows.map((r) => [Number(r.invoice_id), Number(r.amt)]));
  return new Map(invs.map((i) => [i.id, i.amount + i.tax - i.received - (P.get(i.id) ?? 0)]));
}
