import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";
import { logIntegration } from "@/lib/server/audit";

const Body = z.object({ csv: z.string().min(1).max(200_000) });

/** FBANK 入金明細の取込 (CSV: 入金日,振込依頼人名,金額) */
export const POST = route(async ({ req }) => {
  const { csv } = await body(req, Body);
  const rows = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).filter((l) => !l.startsWith("入金日"));
  const values = rows.map((l, i) => {
    const [date, payer, amount] = l.split(",").map((x) => x.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !payer || !/^\d+$/.test(amount ?? "")) throw new ApiError(400, `${i + 1}行目の形式が不正です: ${l}`);
    return { receivedDate: date, payerName: payer, amount: Number(amount), method: "振込", source: "FBANK" };
  });
  if (!values.length) throw new ApiError(400, "取込データがありません");
  await db.transaction(async (tx) => {
    await tx.insert(s.receipts).values(values);
    await logIntegration(tx, { system: "FBANK", direction: "受信", kind: "入金明細取込", status: "正常", count: values.length });
  });
  return { imported: values.length };
}, { roles: ["ops", "ga_mgr", "ga"] });
