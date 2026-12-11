import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";
import { BILLING_OPS, invoiceRemains } from "@/lib/server/billing";

const Body = z.discriminatedUnion("action", [
  // 候補確認・配賦: 入金額を請求ごとに割り当てて保存 (配賦済)
  z.object({
    action: z.literal("save"),
    allocations: z.array(z.object({ invoiceId: z.number().int().positive(), amount: z.number().int().positive() })).min(1, "配賦先の請求を選択してください"),
    noticePath: z.string().trim().max(300).nullish().transform((v) => v || null),
    note: z.string().trim().max(200).nullish().transform((v) => v || null),
  }),
  z.object({ action: z.literal("confirm") }), // 消込確定: 請求の入金済額・状態を更新
  z.object({ action: z.literal("clear") }), // 配賦の取消 (未消込に戻す)
]);

/** 入金取込 → 候補確認・配賦 → 消込確定 */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  return db.transaction(async (tx) => {
    const rc = await tx.query.receipts.findFirst({ where: eq(s.receipts.id, id) });
    if (!rc) throw notFound("入金");
    if (rc.status === "消込済") throw new ApiError(409, "既に消込確定済みです");

    if (v.action === "clear") {
      await tx.delete(s.receiptAllocations).where(eq(s.receiptAllocations.receiptId, id));
      await tx.update(s.receipts).set({ status: "未消込" }).where(eq(s.receipts.id, id));
      await writeHistory(tx, "receipt", id, "配賦取消", user.id);
      return { status: "未消込" };
    }

    if (v.action === "save") {
      const ids = v.allocations.map((a) => a.invoiceId);
      if (new Set(ids).size !== ids.length) throw new ApiError(400, "同じ請求書が重複しています");
      const total = v.allocations.reduce((a, x) => a + x.amount, 0);
      if (total !== rc.amount) throw new ApiError(400, `配賦額の合計 (¥${total.toLocaleString("ja-JP")}) が入金額 (¥${rc.amount.toLocaleString("ja-JP")}) と一致しません`);
      const invs = await tx.select().from(s.invoices).where(inArray(s.invoices.id, ids));
      const remains = await invoiceRemains(tx, ids, id);
      for (const a of v.allocations) {
        const inv = invs.find((x) => x.id === a.invoiceId);
        if (!inv) throw notFound("請求書");
        if (!["発行済", "一部入金"].includes(inv.status)) throw new ApiError(409, `${inv.code} は${inv.status}のため配賦できません`);
        const remain = remains.get(inv.id) ?? 0;
        if (a.amount > remain) throw new ApiError(400, `${inv.code} の配賦額が請求残 (¥${remain.toLocaleString("ja-JP")}) を超えています`);
      }
      await tx.delete(s.receiptAllocations).where(eq(s.receiptAllocations.receiptId, id));
      await tx.insert(s.receiptAllocations).values(v.allocations.map((a) => ({ receiptId: id, ...a })));
      await tx.update(s.receipts).set({ status: "配賦済", noticePath: v.noticePath, note: v.note }).where(eq(s.receipts.id, id));
      await writeHistory(tx, "receipt", id, "配賦", user.id, { allocations: v.allocations });
      return { status: "配賦済" };
    }

    // 消込確定
    if (rc.status !== "配賦済") throw new ApiError(409, "配賦を保存してから消込確定してください");
    const allocs = await tx.select().from(s.receiptAllocations).where(eq(s.receiptAllocations.receiptId, id));
    const invs = await tx.select().from(s.invoices).where(inArray(s.invoices.id, allocs.map((a) => a.invoiceId)));
    for (const a of allocs) {
      const inv = invs.find((x) => x.id === a.invoiceId)!;
      const total = inv.amount + inv.tax;
      const received = inv.received + a.amount;
      if (received > total) throw new ApiError(400, `${inv.code} の入金額が請求残を超えています。配賦をやり直してください`);
      await tx.update(s.invoices).set({ received, status: received >= total ? "入金済" : "一部入金" }).where(eq(s.invoices.id, inv.id));
      await writeHistory(tx, "invoice", inv.id, "消込", user.id, { receipt: id, amount: a.amount });
    }
    await tx.update(s.receipts).set({ status: "消込済", invoiceId: allocs[0]?.invoiceId ?? null, matchedAt: new Date() }).where(eq(s.receipts.id, id));
    await logIntegration(tx, { system: "Galileopt", direction: "送信", kind: "入金仕訳CSV", status: "正常", count: allocs.length, message: `${rc.payerName} 普通預金/売掛金 ${rc.amount.toLocaleString("ja-JP")}円 (${invs.map((i) => i.code).join(", ")})` });
    await writeHistory(tx, "receipt", id, "消込確定", user.id);
    return { status: "消込済" };
  });
}, { roles: BILLING_OPS });
