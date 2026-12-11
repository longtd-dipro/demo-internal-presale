import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { ExpenseBody } from "@/lib/server/expense";
import { writeHistory } from "@/lib/server/audit";

/** 申請書の削除 (本人・下書きのみ) */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  const e = await db.query.expenses.findFirst({ where: eq(s.expenses.id, id) });
  if (!e) throw notFound("申請書");
  if (e.employeeId !== user.id && user.role !== "admin") throw new ApiError(403, "本人のみ削除できます");
  if (!["下書き", "差戻し"].includes(e.status)) throw new ApiError(409, `${e.status}の申請書は削除できません`);
  await db.delete(s.expenses).where(eq(s.expenses.id, id));
  await writeHistory(db, "expense", id, "削除", user.id);
  return { ok: true };
});

const PayBody = z.object({
  action: z.enum(["pay", "settle"]).default("pay"),
  payMethod: z.enum(["振込", "現金"]).optional(),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().trim().max(300).optional(),
});

/**
 * 総務の処理
 *  - pay:    承認済の経費・支払依頼を支払済にする / 仮払申請は「支給実績」(支給方法・支給日) を登録
 *  - settle: 仮払の精算 (経費精算に仮払を紐付けたもの) で、返金 / 追加支給を確認して差額精算を完了する
 */
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, PayBody);
  const today = new Date().toISOString().slice(0, 10);
  return db.transaction(async (tx) => {
    const e = await tx.query.expenses.findFirst({ where: eq(s.expenses.id, id) });
    if (!e) throw notFound("申請書");
    if (v.action === "pay") {
      if (e.status !== "承認済") throw new ApiError(409, "承認済の申請書のみ支払済にできます");
      if (e.advanceId) throw new ApiError(409, "仮払の精算は「差額精算を完了」で処理してください");
      if (e.kind === "仮払申請" && !v.payMethod) throw new ApiError(400, "支給方法 (振込 / 現金) を選択してください");
      await tx.update(s.expenses).set({ status: "支払済", payMethod: v.payMethod ?? "振込", paidAt: v.paidAt ?? today }).where(eq(s.expenses.id, id));
      await writeHistory(tx, "expense", id, e.kind === "仮払申請" ? "支給" : "支払", user.id, { payMethod: v.payMethod, paidAt: v.paidAt });
      return { ok: true };
    }
    // 差額精算
    if (!e.advanceId) throw new ApiError(400, "仮払に紐付いた精算ではありません");
    if (e.status !== "承認済") throw new ApiError(409, "承認済の精算のみ差額精算できます");
    const adv = await tx.query.expenses.findFirst({ where: eq(s.expenses.id, e.advanceId) });
    if (!adv) throw notFound("仮払申請");
    if (adv.status !== "支払済") throw new ApiError(409, `仮払 ${adv.code} の支給実績が登録されていません`);
    if (adv.settledAt) throw new ApiError(409, `仮払 ${adv.code} は既に精算済みです`);
    const diff = adv.amount - e.amount; // + 返金 / − 追加支給
    if (diff !== 0 && !v.payMethod) throw new ApiError(400, `${diff > 0 ? "返金" : "追加支給"}の方法 (振込 / 現金) を選択してください`);
    const label = diff > 0 ? `返金 ${diff.toLocaleString("ja-JP")}円 受領` : diff < 0 ? `追加支給 ${(-diff).toLocaleString("ja-JP")}円 支給` : "差額なし";
    const note = [label, v.payMethod, v.note].filter(Boolean).join(" / ");
    const now = new Date();
    await tx.update(s.expenses).set({ status: "支払済", payMethod: v.payMethod ?? null, paidAt: v.paidAt ?? today, settledAt: now, settleNote: note }).where(eq(s.expenses.id, id));
    await tx.update(s.expenses).set({ settledAt: now, settleNote: note }).where(eq(s.expenses.id, adv.id));
    await writeHistory(tx, "expense", id, "差額精算", user.id, { advance: adv.code, diff, note });
    return { ok: true, diff };
  });
}, { roles: ["ga_mgr", "ga"] });

/** 申請書の修正 (本人・下書き/差戻しのみ) */
export const PUT = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, ExpenseBody);
  const e = await db.query.expenses.findFirst({ where: eq(s.expenses.id, id) });
  if (!e) throw notFound("申請書");
  if (e.employeeId !== user.id && user.role !== "admin") throw new ApiError(403, "本人のみ修正できます");
  if (!["下書き", "差戻し"].includes(e.status)) throw new ApiError(409, `${e.status}の申請書は修正できません`);
  const { items, ...head } = v;
  const amount = items.reduce((a, x) => a + x.amount, 0);
  await db.transaction(async (tx) => {
    await tx.update(s.expenses).set({ ...head, amount }).where(eq(s.expenses.id, id));
    await tx.delete(s.expenseItems).where(eq(s.expenseItems.expenseId, id));
    await tx.insert(s.expenseItems).values(items.map((it) => ({ ...it, expenseId: id })));
    await writeHistory(tx, "expense", id, "更新", user.id, { amount: { from: e.amount, to: amount } });
  });
  return { id };
});
