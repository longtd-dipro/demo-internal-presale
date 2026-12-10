import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";

export const PoItem = z.object({ name: z.string().trim().min(1).max(200), spec: z.string().max(200).nullish(), qty: z.number().min(0), unit: z.string().max(10).nullish(), unitPrice: z.number().int().min(0) });
export const PoBody = z.object({
  orderId: z.number().int().positive(), vendorId: z.number().int().positive(), kind: z.enum(["工事発注", "機器発注", "アズビル発注"]), costItem: z.string().min(1).max(50),
  title: z.string().trim().min(1).max(200), issueDate: z.string(), deliveryDate: z.string().nullish(), specialNote: z.string().max(2000).nullish(),
  items: z.array(PoItem).min(1, "明細を1行以上入力してください").max(200),
});

/** 予算残チェック: 同一費目の (承認済予算 − 既発注) を超えるか */
export async function budgetCheck(orderId: number, costItem: string, amount: number, excludePoId?: number) {
  const b = await db.execute<{ budget: string }>(sql`
    select coalesce(sum(bi.amount), 0) budget from budget_items bi
    where bi.budget_id = (select id from budgets where order_id = ${orderId} and status = '承認済' order by version desc limit 1) and bi.cost_item = ${costItem}`);
  const p = await db.execute<{ ordered: string }>(sql`
    select coalesce(sum(amount), 0) ordered from purchase_orders where order_id = ${orderId} and cost_item = ${costItem} and status <> '差戻し' and id <> ${excludePoId ?? 0}`);
  const budget = Number(b.rows[0].budget), ordered = Number(p.rows[0].ordered);
  return { budget, ordered, remain: budget - ordered - amount, over: budget > 0 && ordered + amount > budget };
}

