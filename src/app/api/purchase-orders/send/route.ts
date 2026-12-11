import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { logIntegration, writeHistory } from "@/lib/server/audit";

const Body = z.object({ ids: z.array(z.number().int().positive()).min(1) });

/** 発注確定 → BtoBプラットフォーム API / アズビル WebEDI へ送信 (プロトタイプ: 送信をシミュレート) */
export const POST = route(async ({ req, user }) => {
  const { ids } = await body(req, Body);
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(s.purchaseOrders).where(and(inArray(s.purchaseOrders.id, ids), eq(s.purchaseOrders.status, "承認済")));
    const targets = rows.filter((r) => ["未送信", "エラー"].includes(r.sendStatus));
    if (!targets.length) throw new ApiError(409, "送信対象 (承認済・未送信) の発注がありません");
    for (const r of targets) {
      await tx.update(s.purchaseOrders).set({ sendStatus: "送信済", sentMethod: r.kind === "アズビル発注" ? "WebEDI" : "BtoB", sentAt: new Date().toISOString().slice(0, 10) }).where(eq(s.purchaseOrders.id, r.id));
      await writeHistory(tx, "po", r.id, "送信", user.id, { system: r.kind === "アズビル発注" ? "WebEDI" : "BtoB" });
    }
    const az = targets.filter((r) => r.kind === "アズビル発注").length;
    if (az) await logIntegration(tx, { system: "アズビル WebEDI", direction: "送信", kind: "アズビル発注", status: "正常", count: az });
    if (targets.length - az) await logIntegration(tx, { system: "BtoBプラットフォーム", direction: "送信", kind: "発注API", status: "正常", count: targets.length - az });
    return { sent: targets.length };
  });
});
