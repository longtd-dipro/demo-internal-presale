import { z } from "zod";
import { body, route } from "@/lib/server/api";
import { executeBatch, extractBatch } from "@/lib/server/batch-run";

const Month = z.string().regex(/^\d{4}-\d{2}$/);

/** 抽出 */
export const GET = route<{ key: string }>(async ({ req, params }) => {
  const month = Month.parse(new URL(req.url).searchParams.get("month"));
  return { rows: await extractBatch(params.key, month) };
}, { roles: ["ga_mgr", "ga", "ops", "tech_mgr", "exec"] });

/** 実行 */
export const POST = route<{ key: string }>(async ({ req, user, params }) => {
  const { month } = await body(req, z.object({ month: Month }));
  return executeBatch(params.key, month, user);
}, { roles: ["ga_mgr", "ga", "ops", "tech_mgr"] });
