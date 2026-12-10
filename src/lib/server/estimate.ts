import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { schema as s, type Tx } from "@/db";

export const Item = z.object({ name: z.string().trim().min(1).max(200), spec: z.string().max(200).nullish(), qty: z.number().min(0), unit: z.string().max(10).nullish(), listPrice: z.number().int().min(0), netPrice: z.number().int().min(0), costPrice: z.number().int().min(0) });
export const EstimateBody = z.object({
  dealId: z.number().int().positive().nullish(), title: z.string().trim().min(1).max(200), issueDate: z.string(), validUntil: z.string().nullish(),
  submitTo: z.string().max(200).nullish(), attention: z.string().max(100).nullish(), note: z.string().max(2000).nullish(), isValid: z.boolean().default(true),
  items: z.array(Item).max(300).default([]),
});

/** 明細から金額を集計し、明細を差し替える。有効見積は商談につき1件 */
export async function saveItems(tx: Tx, estimateId: number, items: z.infer<typeof Item>[]) {
  await tx.delete(s.estimateItems).where(eq(s.estimateItems.estimateId, estimateId));
  const rows = items.map((it, i) => ({ ...it, qty: String(it.qty), seq: i + 1, estimateId }));
  if (rows.length) await tx.insert(s.estimateItems).values(rows);
  const sum = (k: "listPrice" | "netPrice" | "costPrice") => Math.round(items.reduce((a, x) => a + x[k] * x.qty, 0));
  return { amountList: sum("listPrice"), amountNet: sum("netPrice"), amountCost: sum("costPrice") };
}
export async function exclusiveValid(tx: Tx, estimateId: number, dealId?: number | null) {
  if (dealId) await tx.update(s.estimates).set({ isValid: false }).where(and(eq(s.estimates.dealId, dealId), ne(s.estimates.id, estimateId)));
}

