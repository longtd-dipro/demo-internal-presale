import { inArray } from "drizzle-orm";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { logIntegration } from "@/lib/server/audit";
import { exportTable, runReport } from "@/lib/server/report-run";

/** 帳票の集計 / 外部データ出力 (?table=) */
export const GET = route<{ key: string }>(async ({ req, params }) => {
  const u = new URL(req.url);
  if (params.key === "external_export" && u.searchParams.get("table")) {
    const rows = await exportTable(u.searchParams.get("table")!);
    await logIntegration(db, { system: "データ出力", direction: "送信", kind: `外部データ出力 CSV (${u.searchParams.get("table")})`, status: "正常", count: rows.length });
    return { rows };
  }
  const month = u.searchParams.get("month") ?? dayjs().format("YYYY-MM");
  if (!/^\d{4}-\d{2}$/.test(month)) throw new ApiError(400, "対象月が不正です");
  return { rows: await runReport(params.key, month) };
});

/** チェックリストの確認済 */
export const POST = route<{ key: string }>(async ({ req, params }) => {
  const v = await body(req, z.object({ ids: z.array(z.number().int().positive()).min(1) }));
  if (params.key !== "stock_checklist") throw new ApiError(400, "この帳票では確認できません");
  await db.update(s.inventoryMoves).set({ confirmed: true }).where(inArray(s.inventoryMoves.id, v.ids));
  return { ok: true };
}, { roles: ["ga_mgr", "ga", "ops", "tech_mgr"] });
