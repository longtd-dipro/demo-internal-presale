import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import dayjs from "dayjs";
import { sql } from "drizzle-orm";

const Body = z.object({
  dealId: z.number().int().positive().nullish(),
  name: z.string().trim().min(1).max(200),
  customerId: z.number().int().positive(),
  buildingId: z.number().int().positive().nullish(),
  salesId: z.number().int().positive().nullish(),
  managerId: z.number().int().positive().nullish(),
  departmentId: z.number().int().positive().nullish(),
  kind: z.string().max(20),
  contractAmount: z.number().int().min(0),
  orderBudget: z.number().int().min(0).nullish().transform((v) => v ?? 0), // 未入力 (null) は 0
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  contractDate: z.string().nullish(),
  site: z.string().max(300).nullish(),
  note: z.string().max(2000).nullish(),
  regType: z.enum(["新規受注", "追加工事", "既存予算変更"]).default("新規受注"),
  parentOrderId: z.number().int().positive().nullish(),
  clientPoNo: z.string().trim().max(50).nullish(),
  clientPoPath: z.string().trim().max(300).nullish(),
});

/** 受注登録 (SC14) — 受注No. は K-YYYY-NNNN で自動採番 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  if (v.startDate && v.endDate && v.startDate > v.endDate) throw new ApiError(400, "工期の終了日が開始日より前です");
  if (v.regType === "追加工事" && !v.parentOrderId) throw new ApiError(400, "追加工事は元工事を選択してください");
  if (v.regType === "既存予算変更") throw new ApiError(400, "既存工事の予算変更は、元工事の実行予算タブで新しい版を作成してください");
  return db.transaction(async (tx) => {
    const head = `K-${dayjs().format("YYYY")}-`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${head}))`);
    const r = await tx.execute<{ max: string | null }>(sql`select max(code) max from orders where code like ${head + "%"}`);
    const code = head + String((r.rows[0].max ? Number(r.rows[0].max.slice(head.length)) : 0) + 1).padStart(4, "0");
    const [o] = await tx.insert(s.orders).values({ ...v, code, status: "下書き", completion: "未成", recognition: v.contractAmount >= 50_000_000 ? "工事進行基準" : "工事完成基準" }).returning();
    if (v.dealId) await tx.update(s.deals).set({ updatedAt: new Date() }).where(eq(s.deals.id, v.dealId));
    // 標準の会議予定を自動作成 (会議記録のチェック)
    const base = dayjs(v.startDate ?? undefined);
    await tx.insert(s.meetings).values(["着工会議", "技術検討・予算会議", "進捗会議", "完了・報告会議"].map((kind, i) => ({ orderId: o.id, kind, planDate: base.add(i * 45, "day").format("YYYY-MM-DD"), status: "予定" })));
    await writeHistory(tx, "order", o.id, "登録", user.id, v);
    return o;
  });
});
