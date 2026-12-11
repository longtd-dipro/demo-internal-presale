import { ExpenseBody as Body } from "@/lib/server/expense";
import { db, schema as s } from "@/db";
import { body, route } from "@/lib/server/api";
import { nextCode, writeHistory } from "@/lib/server/audit";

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
