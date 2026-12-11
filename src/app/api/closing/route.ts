import { and, between, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";
import { BILLING_OPS, ISSUED } from "@/lib/server/billing";
import { closingWarnings, monthRange } from "@/lib/server/closing";

const Body = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  checked: z.boolean().default(false), // 未検収・未請求の確認済
});

/** 売上月締: 対象月の発行済請求を売上として確定し、会計 (Galileopt) へ連携する */
export const POST = route(async ({ req, user }) => {
  const { month, checked } = await body(req, Body);
  return db.transaction(async (tx) => {
    const exists = await tx.query.salesClosings.findFirst({ where: eq(s.salesClosings.month, month) });
    if (exists) throw new ApiError(409, `${month} は既に売上月締済です`);
    const warnings = await closingWarnings(tx, month);
    if (warnings.length && !checked) throw new ApiError(400, `確認事項が ${warnings.length} 件あります。内容を確認し「未検収・未請求を確認済」にチェックしてください`);
    const [from, to] = monthRange(month);
    const invs = await tx.select().from(s.invoices).where(and(inArray(s.invoices.status, ISSUED), between(s.invoices.issueDate, from, to), isNull(s.invoices.closingId)));
    const amount = invs.reduce((a, i) => a + i.amount, 0);
    const [c] = await tx.insert(s.salesClosings).values({ month, invoiceCount: invs.length, amount, closedBy: user.id }).returning();
    if (invs.length) await tx.update(s.invoices).set({ closingId: c.id }).where(inArray(s.invoices.id, invs.map((i) => i.id)));
    await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "売上月締CSV", status: "正常", count: invs.length, message: `${month} 売上 ${amount.toLocaleString("ja-JP")}円` });
    await writeHistory(tx, "sales_closing", c.id, "月締", user.id, { month, count: invs.length, amount, warnings: warnings.length });
    return c;
  });
}, { roles: BILLING_OPS });
