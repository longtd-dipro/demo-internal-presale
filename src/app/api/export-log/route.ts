import { z } from "zod";
import { db } from "@/db";
import { body, route } from "@/lib/server/api";
import { logIntegration } from "@/lib/server/audit";

/** 画面からの CSV 出力を履歴に記録 (データ出力履歴) */
export const POST = route(async ({ req }) => {
  const v = await body(req, z.object({ name: z.string().max(100), count: z.number().int().min(0) }));
  await logIntegration(db, { system: "データ出力", direction: "送信", kind: `CSV出力 ${v.name}`, status: "正常", count: v.count });
  return { ok: true };
});
