import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, notFound, route } from "@/lib/server/api";
import { submitApproval } from "@/lib/server/approval";
import { docKind } from "@/lib/doc-kinds";

const Body = z.object({
  type: z.enum(["estimate", "order", "budget", "po", "expense", "attendance", "document", "vendor"]),
  id: z.number().int().positive().optional(),
  ids: z.array(z.number().int().positive()).optional(), // 出面: 対象レコード
});

/** 承認申請 (共通) — 対象の内容から件名・金額を組み立て、承認ルートを展開する */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const editable = (st: string) => { if (!["下書き", "差戻し"].includes(st)) throw new ApiError(409, `現在の状態(${st})では申請できません`); };
    switch (v.type) {
      case "estimate": {
        const e = await tx.query.estimates.findFirst({ where: eq(s.estimates.id, v.id!) });
        if (!e) throw notFound("見積");
        editable(e.status);
        if (!e.amountNet) throw new ApiError(400, "見積明細を入力してください");
        return submitApproval(tx, user, { type: "estimate", targetId: e.id, title: `見積書 ${e.title}`, summary: `${e.code} 仕切 ${e.amountNet.toLocaleString("ja-JP")}円 / 提出先 ${e.submitTo ?? ""}`, amount: e.amountNet });
      }
      case "order": {
        const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, v.id!) });
        if (!o) throw notFound("受注");
        editable(o.status);
        return submitApproval(tx, user, { type: "order", targetId: o.id, orderId: o.id, title: `受注登録 ${o.name}`, summary: `${o.code} 受注金額 ${o.contractAmount.toLocaleString("ja-JP")}円`, amount: o.contractAmount });
      }
      case "budget": {
        const b = await tx.query.budgets.findFirst({ where: eq(s.budgets.id, v.id!) });
        if (!b) throw notFound("実行予算");
        editable(b.status);
        if (!b.total) throw new ApiError(400, "予算明細を入力してください");
        const o = await tx.query.orders.findFirst({ where: eq(s.orders.id, b.orderId) });
        const prev = await tx.query.budgets.findFirst({ where: (x, { and, eq, lt }) => and(eq(x.orderId, b.orderId), eq(x.status, "承認済"), lt(x.version, b.version)), orderBy: (x, { desc }) => desc(x.version) });
        const delta = prev ? ` (前回比 ${b.total - prev.total >= 0 ? "+" : ""}${(b.total - prev.total).toLocaleString("ja-JP")}円)` : "";
        return submitApproval(tx, user, { type: "budget", targetId: b.id, orderId: b.orderId, title: `${o?.name} 実行予算 第${b.version}版`, summary: `実行予算 ${b.total.toLocaleString("ja-JP")}円${delta}`, amount: b.total });
      }
      case "po": {
        const p = await tx.query.purchaseOrders.findFirst({ where: eq(s.purchaseOrders.id, v.id!) });
        if (!p) throw notFound("発注");
        editable(p.status);
        const vendor = await tx.query.vendors.findFirst({ where: eq(s.vendors.id, p.vendorId) });
        if (vendor?.status !== "本登録") throw new ApiError(400, `取引先「${vendor?.name}」が本登録されていません (与信審査が必要です)`);
        return submitApproval(tx, user, { type: "po", targetId: p.id, orderId: p.orderId, title: `${p.kind} ${p.title}`, summary: `${p.code} ${vendor.name} ${p.amount.toLocaleString("ja-JP")}円`, amount: p.amount });
      }
      case "expense": {
        const e = await tx.query.expenses.findFirst({ where: eq(s.expenses.id, v.id!) });
        if (!e) throw notFound("申請書");
        editable(e.status);
        if (e.employeeId !== user.id && user.role !== "admin") throw new ApiError(403, "本人のみ申請できます");
        return submitApproval(tx, user, { type: "expense", targetId: e.id, orderId: e.orderId, title: `${e.kind} ${e.title}`, summary: `${e.code} ${e.amount.toLocaleString("ja-JP")}円`, amount: e.amount });
      }
      case "document": {
        const d = await tx.query.documents.findFirst({ where: eq(s.documents.id, v.id!) });
        if (!d) throw notFound("帳票");
        editable(d.status);
        const k = docKind(d.kind);
        if (!k?.approval) throw new ApiError(400, "この帳票は承認対象ではありません");
        return submitApproval(tx, user, { type: "document", targetId: d.id, orderId: d.orderId, title: `${k.label} ${d.title}`, summary: `${d.code}${d.amount ? ` ${d.amount.toLocaleString("ja-JP")}円` : ""}`, amount: d.amount });
      }
      case "vendor": {
        const vd = await tx.query.vendors.findFirst({ where: eq(s.vendors.id, v.id!) });
        if (!vd) throw notFound("取引先");
        if (!["仮登録", "取引停止"].includes(vd.status)) throw new ApiError(409, `現在の状態(${vd.status})では与信審査を申請できません`);
        if (vd.nda !== "確認済") throw new ApiError(400, "NDA確認が「確認済」になっていません");
        if (vd.antisocial !== "確認済") throw new ApiError(400, "反社チェックが「確認済」になっていません (要確認の場合は総務へ相談してください)");
        if (!vd.creditReview?.trim()) throw new ApiError(400, "与信・反社確認結果を入力してください");
        return submitApproval(tx, user, { type: "vendor", targetId: vd.id, title: `与信審査 ${vd.name}`, summary: `${vd.code} ${vd.kind} 与信限度額 ${vd.creditLimit.toLocaleString("ja-JP")}円`, amount: vd.creditLimit });
      }
      case "attendance": {
        const ids = v.ids ?? [];
        if (!ids.length) throw new ApiError(400, "申請する出面がありません");
        const rows = await tx.select().from(s.attendances).where(inArray(s.attendances.id, ids));
        if (rows.some((r) => r.employeeId !== user.id && user.role !== "admin")) throw new ApiError(403, "本人の出面のみ申請できます");
        const draft = rows.filter((r) => r.status === "下書き");
        if (!draft.length) throw new ApiError(409, "申請可能な出面 (下書き) がありません");
        const h = draft.reduce((a, r) => a + Number(r.hours) + Number(r.overtime), 0);
        const dates = draft.map((r) => r.workDate).sort();
        return submitApproval(tx, user, { type: "attendance", targetId: draft[0].id, title: `出面 ${dates[0]}〜${dates[dates.length - 1]}`, summary: `${draft.length}件 計${h}h`, amount: 0, payload: { ids: draft.map((r) => r.id) } });
      }
    }
  });
});
