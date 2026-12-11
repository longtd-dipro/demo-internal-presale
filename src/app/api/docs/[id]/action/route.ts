import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";
import { docKind } from "@/lib/doc-kinds";

const Body = z.object({ action: z.enum(["status", "issue", "receive"]), status: z.string().max(20).optional() });

/** 帳票の状態変更・業務処理 (在庫出荷依頼 → 出庫実行 など) */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const d = await tx.query.documents.findFirst({ where: eq(s.documents.id, id) });
    if (!d) throw notFound("帳票");
    const k = docKind(d.kind)!;
    if (v.action === "status") {
      if (!v.status || !(k.statuses ?? []).concat(["下書き"]).includes(v.status)) throw new ApiError(400, "状態が不正です");
      if (k.approval) throw new ApiError(400, "承認対象の帳票は承認ワークフローで状態が変わります");
      await tx.update(s.documents).set({ status: v.status, locked: ["確定", "完了"].includes(v.status), updatedAt: new Date() }).where(eq(s.documents.id, id));
      await writeHistory(tx, "document", id, v.status, user.id);
      return { ok: true };
    }
    // 受渡確認など後続の確認
    if (v.action === "receive") {
      if (!k.followUp || !k.followUp.when.includes(d.status)) throw new ApiError(409, "この帳票では受渡確認できません");
      await tx.update(s.documents).set({ status: k.followUp.to, locked: true, updatedAt: new Date() }).where(eq(s.documents.id, id));
      await writeHistory(tx, "document", id, k.followUp.to, user.id);
      return { ok: true };
    }
    // 出庫実行: 在庫数を減らし、出庫先の工事原価へ振替 (在庫払出)
    if (v.action === "issue") {
      if (k.action?.key !== "issue" || !k.action.when.includes(d.status)) throw new ApiError(409, "この帳票では出庫できません");
      if (!d.orderId) throw new ApiError(400, "出庫先の工事を指定してください");
      const lines = d.lines.map((l) => ({ itemId: Number(l.itemId), qty: Number(l.qty) })).filter((l) => l.itemId && l.qty > 0);
      if (!lines.length) throw new ApiError(400, "出庫する品目を入力してください");
      const items = await tx.select().from(s.inventoryItems).where(inArray(s.inventoryItems.id, lines.map((l) => l.itemId)));
      for (const l of lines) {
        const it = items.find((x) => x.id === l.itemId);
        if (!it) throw new ApiError(400, "品目が見つかりません");
        if (l.qty > it.qty) throw new ApiError(400, `${it.name} の在庫 (${it.qty}${it.unit}) が不足しています`);
      }
      for (const l of lines) {
        const it = items.find((x) => x.id === l.itemId)!;
        await tx.update(s.inventoryItems).set({ qty: it.qty - l.qty, updatedAt: new Date() }).where(eq(s.inventoryItems.id, it.id));
        await tx.insert(s.inventoryMoves).values({ itemId: it.id, kind: "出庫", qty: l.qty, orderId: d.orderId, moveDate: dayjs().format("YYYY-MM-DD"), note: `${d.code} 出荷依頼`, createdBy: user.id });
      }
      const amount = lines.reduce((a, l) => a + l.qty * items.find((x) => x.id === l.itemId)!.unitPrice, 0);
      await tx.update(s.documents).set({ status: "完了", locked: true, amount, updatedAt: new Date() }).where(eq(s.documents.id, id));
      await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "原価振替仕訳", status: "正常", count: lines.length, message: `${d.code} 在庫払出 ${amount.toLocaleString("ja-JP")}円` });
      await writeHistory(tx, "document", id, "出庫", user.id, { amount });
      return { ok: true, amount };
    }
  });
});
