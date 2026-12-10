import { z } from "zod";
import { db, schema as s } from "@/db";
import { body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

const Item = z.object({ useDate: z.string(), account: z.string().min(1).max(50), description: z.string().trim().min(1).max(200), amount: z.number().int().positive(), receipt: z.boolean().default(true) });
const Body = z.object({
  kind: z.enum(["旅費交通費", "交際費", "経費精算", "仮払申請", "支払依頼"]), title: z.string().trim().min(1).max(200), orderId: z.number().int().positive().nullish(),
  applyDate: z.string(), note: z.string().max(2000).nullish(), items: z.array(Item).min(1, "明細を1行以上入力してください").max(100),
});

/** 経費・申請書の作成 (SC55) */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "expenses", "EX");
    const amount = v.items.reduce((a, x) => a + x.amount, 0);
    const { items, ...head } = v;
    const [e] = await tx.insert(s.expenses).values({ ...head, code, amount, employeeId: user.id, status: "下書き" }).returning();
    await tx.insert(s.expenseItems).values(items.map((it) => ({ ...it, expenseId: e.id })));
    await writeHistory(tx, "expense", e.id, "登録", user.id, { code, amount });
    return e;
  });
});
