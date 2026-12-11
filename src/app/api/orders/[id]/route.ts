import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { diffOf, writeHistory } from "@/lib/server/audit";

const Body = z.object({
  name: z.string().trim().min(1).max(200), customerId: z.number().int().positive(), buildingId: z.number().int().positive().nullish(),
  salesId: z.number().int().positive().nullish(), managerId: z.number().int().positive().nullish(), departmentId: z.number().int().positive().nullish(),
  kind: z.string().max(20), contractAmount: z.number().int().min(0), orderBudget: z.number().int().min(0).nullish().transform((v) => v ?? 0), startDate: z.string().nullish(), endDate: z.string().nullish(),
  contractDate: z.string().nullish(), site: z.string().max(300).nullish(), note: z.string().max(2000).nullish(),
  progress: z.number().int().min(0).max(100), completion: z.enum(["未成", "完成"]), recognition: z.string().max(20).nullish(),
  regType: z.enum(["新規受注", "追加工事", "既存予算変更"]), parentOrderId: z.number().int().positive().nullish(),
  clientPoNo: z.string().trim().max(50).nullish(), clientPoPath: z.string().trim().max(300).nullish(),
  completedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
}).partial();

/** 受注情報の更新。承認後は契約金額の変更不可 (変更契約は再申請) */
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const before = await tx.query.orders.findFirst({ where: eq(s.orders.id, id) });
    if (!before) throw notFound("受注");
    if (before.status === "承認待ち" && (v.contractAmount !== undefined || v.customerId !== undefined)) throw new ApiError(409, "承認待ちのため契約情報は変更できません");
    if (v.completion === "完成" && before.status !== "承認済") throw new ApiError(409, "受注承認前は完成にできません");
    // 竣工確認: 竣工日を記録 (未指定は本日)
    if (v.completion === "完成" && before.completion !== "完成" && !v.completedDate) v.completedDate = new Date().toISOString().slice(0, 10);
    if (v.completion === "未成") v.completedDate = null;
    const patch = { ...v, ...(before.status === "承認済" && v.contractAmount !== undefined && v.contractAmount !== before.contractAmount ? { status: "下書き" } : {}), updatedAt: new Date() };
    const [row] = await tx.update(s.orders).set(patch).where(eq(s.orders.id, id)).returning();
    await writeHistory(tx, "order", id, "更新", user.id, diffOf(before, v));
    return row;
  });
});
