import "server-only";
import { z } from "zod";

/** 申請書の種別 (ETA: 仮払申請・支払依頼書・経費入力・旅費交通費精算書・交際費会議費清算書・各種立替金清算書) */
export const EXPENSE_KINDS = ["旅費交通費", "交際費", "交際費・会議費", "経費精算", "公的資格取得費用", "健康診断・予防接種", "転勤・単身手当", "仮払申請", "支払依頼"] as const;
const Item = z.object({ useDate: z.string(), account: z.string().min(1).max(50), description: z.string().trim().min(1).max(200), amount: z.number().int().positive(), receipt: z.boolean().default(true) });
const Attachment = z.object({ name: z.string().max(200), type: z.string().max(100), size: z.number().int().max(3_000_000), data: z.string().max(4_200_000).optional() });
export const ExpenseBody = z.object({
  kind: z.enum(EXPENSE_KINDS), title: z.string().trim().min(1).max(200), orderId: z.number().int().positive().nullish(),
  applyDate: z.string(), note: z.string().max(2000).nullish(), payee: z.string().max(200).nullish(), advanceId: z.number().int().positive().nullish(),
  attachments: z.array(Attachment).max(5).default([]),
  items: z.array(Item).min(1, "明細を1行以上入力してください").max(100),
});
