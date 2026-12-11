import { and, eq, inArray, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) });

/** 支払予定日: 取引先の支払条件 (翌月末 / 翌月10日) から算出 */
const payDateOf = (month: string, payDay?: string | null) =>
  payDay === "翌月10日" ? dayjs(month + "-01").add(1, "month").date(10).format("YYYY-MM-DD") : dayjs(month + "-01").add(1, "month").endOf("month").format("YYYY-MM-DD");

/** 支払データ作成 (SC42): 検収済・未払の検収を取引先ごとに集計 (税込) */
export const POST = route(async ({ req, user }) => {
  const { month } = await body(req, Body);
  return db.transaction(async (tx) => {
    const rows = await tx.select({ i: s.inspections, vendorId: s.purchaseOrders.vendorId, taxRate: s.purchaseOrders.taxRate })
      .from(s.inspections).innerJoin(s.purchaseOrders, eq(s.purchaseOrders.id, s.inspections.poId))
      .where(and(eq(s.inspections.status, "検収済"), eq(s.inspections.matchStatus, "照合済"), isNull(s.inspections.paymentId), lte(s.inspections.inspectMonth, month)));
    if (!rows.length) throw new ApiError(409, `${month} 以前の請求書照合済・未払の検収はありません`);
    const vendors = await tx.select().from(s.vendors).where(inArray(s.vendors.id, [...new Set(rows.map((r) => r.vendorId))]));
    const batchCode = `PAY-${month.replace("-", "")}-${dayjs().format("HHmmss")}`;
    const created = [];
    for (const v of vendors) {
      const mine = rows.filter((r) => r.vendorId === v.id);
      const amount = mine.reduce((a, r) => a + r.i.amount + Math.floor((r.i.amount * r.taxRate) / 100), 0);
      const fee = v.payMethod === "でんさい" ? 0 : amount >= 30000 ? 660 : 440; // 振込手数料 (当方負担の想定)
      const [p] = await tx.insert(s.payments).values({ batchCode, vendorId: v.id, payDate: payDateOf(month, v.payDay), amount, fee, method: v.payMethod ?? "振込", status: "予定" }).returning();
      await tx.update(s.inspections).set({ paymentId: p.id }).where(inArray(s.inspections.id, mine.map((r) => r.i.id)));
      created.push(p);
    }
    await writeHistory(tx, "payment", created[0].id, "作成", user.id, { batchCode, count: created.length });
    return { batchCode, count: created.length };
  });
}, { roles: ["ops", "ga_mgr", "ga"] });
