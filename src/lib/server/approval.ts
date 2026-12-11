import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { ApiError } from "./api";
import { logIntegration, nextCode, writeHistory } from "./audit";
import type { SessionUser } from "./session";

import { routeFor, type TargetType } from "@/lib/approval-routes";
export { TARGET_LABEL, type TargetType } from "@/lib/approval-routes";

/** 申請: 承認申請レコードとステップを作成し、対象を「承認待ち」にする */
export async function submitApproval(tx: Tx, user: SessionUser, v: {
  type: TargetType; targetId: number; title: string; summary: string; amount: number; orderId?: number | null; payload?: Record<string, unknown>;
}) {
  const open = await tx.query.approvalRequests.findFirst({
    where: and(eq(schema.approvalRequests.targetType, v.type), eq(schema.approvalRequests.targetId, v.targetId), eq(schema.approvalRequests.status, "承認待ち")),
  });
  if (open && v.type !== "attendance") throw new ApiError(409, "既に申請中です");

  const steps = routeFor(v.type, v.amount);
  const code = await nextCode(tx, "approval_requests", "AP");
  const [req] = await tx.insert(schema.approvalRequests).values({
    code, targetType: v.type, targetId: v.targetId, title: v.title, summary: v.summary, amount: v.amount,
    orderId: v.orderId ?? null, payload: v.payload ?? null, applicantId: user.id,
  }).returning();
  await tx.insert(schema.approvalSteps).values(steps.map((s, i) => ({
    requestId: req.id, seq: i + 1, label: s.label, approverRoles: s.roles.join(","), status: i === 0 ? "承認待ち" : "未着手",
  })));
  await setTargetStatus(tx, v.type, v.targetId, "承認待ち", req.payload);
  await writeHistory(tx, v.type, v.targetId, "申請", user.id, { approval: code });
  // 松プラン: LINE WORKS で承認者へプッシュ通知 (モック: 連携ログのみ)
  await logIntegration(tx, { system: "LINE WORKS", direction: "送信", kind: "承認依頼通知", status: "正常", count: 1, message: `${code} ${steps[0].label} へ通知` });
  return req;
}

export function canAct(user: SessionUser, approverRoles: string) {
  return user.role === "admin" || approverRoles.split(",").includes(user.role);
}

/** 承認 / 差戻し */
export async function actApproval(user: SessionUser, requestId: number, action: "approve" | "reject", comment?: string) {
  return db.transaction(async (tx) => {
    const req = await tx.query.approvalRequests.findFirst({ where: eq(schema.approvalRequests.id, requestId) });
    if (!req) throw new ApiError(404, "申請が見つかりません");
    if (req.status !== "承認待ち") throw new ApiError(409, "この申請は既に処理済みです");
    const steps = await tx.query.approvalSteps.findMany({ where: eq(schema.approvalSteps.requestId, requestId), orderBy: (s, { asc }) => asc(s.seq) });
    const cur = steps.find((s) => s.seq === req.currentStep);
    if (!cur) throw new ApiError(500, "承認ステップが不正です");
    if (!canAct(user, cur.approverRoles)) throw new ApiError(403, `「${cur.label}」の承認権限がありません`);
    if (req.applicantId === user.id && user.role !== "admin") throw new ApiError(403, "自分の申請は承認できません");
    if (action === "reject" && !comment?.trim()) throw new ApiError(400, "差戻し理由を入力してください");

    const now = new Date();
    await tx.update(schema.approvalSteps).set({ status: action === "approve" ? "承認済" : "差戻し", actedBy: user.id, actedAt: now, comment: comment ?? null })
      .where(eq(schema.approvalSteps.id, cur.id));

    const type = req.targetType as TargetType;
    if (action === "reject") {
      await tx.update(schema.approvalRequests).set({ status: "差戻し", closedAt: now }).where(eq(schema.approvalRequests.id, req.id));
      await setTargetStatus(tx, type, req.targetId, "差戻し", req.payload);
      await writeHistory(tx, type, req.targetId, "差戻し", user.id, { approval: req.code, comment });
      return { status: "差戻し" };
    }

    const next = steps.find((s) => s.seq === req.currentStep + 1);
    if (next) {
      await tx.update(schema.approvalSteps).set({ status: "承認待ち" }).where(eq(schema.approvalSteps.id, next.id));
      await tx.update(schema.approvalRequests).set({ currentStep: next.seq }).where(eq(schema.approvalRequests.id, req.id));
      await writeHistory(tx, type, req.targetId, "承認", user.id, { approval: req.code, step: cur.label });
      await logIntegration(tx, { system: "LINE WORKS", direction: "送信", kind: "承認依頼通知", status: "正常", count: 1, message: `${req.code} ${next.label} へ通知` });
      return { status: "承認待ち", next: next.label };
    }

    await tx.update(schema.approvalRequests).set({ status: "承認済", closedAt: now }).where(eq(schema.approvalRequests.id, req.id));
    await setTargetStatus(tx, type, req.targetId, "承認済", req.payload);
    await onApproved(tx, type, req.targetId);
    await writeHistory(tx, type, req.targetId, "承認", user.id, { approval: req.code, step: cur.label, final: true });
    return { status: "承認済" };
  });
}

async function setTargetStatus(tx: Tx, type: TargetType, id: number, status: string, payload?: Record<string, unknown> | null) {
  switch (type) {
    case "estimate": await tx.update(schema.estimates).set({ status }).where(eq(schema.estimates.id, id)); break;
    case "order": await tx.update(schema.orders).set({ status }).where(eq(schema.orders.id, id)); break;
    case "budget": await tx.update(schema.budgets).set({ status, approvedAt: status === "承認済" ? new Date() : null }).where(eq(schema.budgets.id, id)); break;
    case "po": await tx.update(schema.purchaseOrders).set({ status }).where(eq(schema.purchaseOrders.id, id)); break;
    case "expense": await tx.update(schema.expenses).set({ status }).where(eq(schema.expenses.id, id)); break;
    case "document": await tx.update(schema.documents).set({ status, updatedAt: new Date() }).where(eq(schema.documents.id, id)); break;
    case "vendor": await tx.update(schema.vendors).set({ status: status === "承認済" ? "本登録" : status === "承認待ち" ? "審査中" : "仮登録", updatedAt: new Date() }).where(eq(schema.vendors.id, id)); break;
    case "attendance": {
      const ids = (payload?.ids as number[] | undefined) ?? [id];
      await tx.update(schema.attendances).set({ status: status === "差戻し" ? "下書き" : status }).where(inArray(schema.attendances.id, ids));
      break;
    }
  }
}

/** 最終承認時の業務連動 */
async function onApproved(tx: Tx, type: TargetType, id: number) {
  if (type === "estimate") {
    // 有効見積の金額を商談金額へ自動反映 (画面イメージの要望)
    const est = await tx.query.estimates.findFirst({ where: eq(schema.estimates.id, id) });
    if (est?.dealId && est.isValid) {
      const deal = await tx.query.deals.findFirst({ where: eq(schema.deals.id, est.dealId) });
      await tx.update(schema.deals).set({
        amountList: est.amountList, amountNet: est.amountNet, amountCost: est.amountCost,
        stage: deal && ["引合", "提案中"].includes(deal.stage) ? "見積提出" : deal?.stage, updatedAt: new Date(),
      }).where(eq(schema.deals.id, est.dealId));
    }
  }
  if (type === "order") {
    const o = await tx.query.orders.findFirst({ where: eq(schema.orders.id, id) });
    if (o?.dealId) await tx.update(schema.deals).set({ stage: "受注", updatedAt: new Date() }).where(eq(schema.deals.id, o.dealId));
  }
  if (type === "po") {
    // BtoBプラットフォーム / アズビル WebEDI の送信対象にする
    const po = await tx.query.purchaseOrders.findFirst({ where: eq(schema.purchaseOrders.id, id) });
    const vendor = po && (await tx.query.vendors.findFirst({ where: eq(schema.vendors.id, po.vendorId) }));
    const target = po?.kind === "アズビル発注" || vendor?.btob;
    await tx.update(schema.purchaseOrders).set({ sendStatus: target ? "未送信" : "対象外" }).where(eq(schema.purchaseOrders.id, id));
  }
}

/**
 * 申請の取り下げ / 取り戻し (申請者本人)
 *  - withdraw (取り下げ): まだ誰も承認していない申請を取り消す
 *  - recall   (取り戻し): 途中まで承認済みでも、最終承認前なら申請者の手元へ戻す
 * どちらも対象データは「下書き」に戻り、修正して再申請できる
 */
export async function cancelApproval(user: SessionUser, requestId: number, mode: "withdraw" | "recall") {
  return db.transaction(async (tx) => {
    const req = await tx.query.approvalRequests.findFirst({ where: eq(schema.approvalRequests.id, requestId) });
    if (!req) throw new ApiError(404, "申請が見つかりません");
    if (req.applicantId !== user.id && user.role !== "admin") throw new ApiError(403, "申請者本人のみ操作できます");
    if (req.status !== "承認待ち") throw new ApiError(409, "承認待ちの申請のみ操作できます");
    const steps = await tx.query.approvalSteps.findMany({ where: eq(schema.approvalSteps.requestId, requestId) });
    if (mode === "withdraw" && steps.some((s) => s.status === "承認済")) throw new ApiError(409, "既に承認が始まっているため取り下げできません (取り戻しを使用してください)");
    const label = mode === "withdraw" ? "取下げ" : "取戻し";
    await tx.update(schema.approvalRequests).set({ status: label, closedAt: new Date() }).where(eq(schema.approvalRequests.id, requestId));
    await tx.update(schema.approvalSteps).set({ status: "未着手" }).where(and(eq(schema.approvalSteps.requestId, requestId), eq(schema.approvalSteps.status, "承認待ち")));
    const type = req.targetType as TargetType;
    if (type === "vendor") await tx.update(schema.vendors).set({ status: "仮登録" }).where(eq(schema.vendors.id, req.targetId));
    else await setTargetStatus(tx, type, req.targetId, type === "attendance" ? "下書き" : "下書き", req.payload);
    await writeHistory(tx, type, req.targetId, label, user.id, { approval: req.code });
    return { status: label };
  });
}
