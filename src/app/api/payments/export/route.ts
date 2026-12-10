import { eq } from "drizzle-orm";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { ApiError, route } from "@/lib/server/api";
import { logIntegration } from "@/lib/server/audit";

const pad = (v: string | number, len: number, c = " ", left = false) => { const t = String(v ?? "").slice(0, len); return left ? t.padStart(len, c) : t.padEnd(len, c); };
const N = (v: string | number, len: number) => pad(v, len, "0", true);

/**
 * 全銀協フォーマット (総合振込) 出力 → FBANK へアップロード
 * 1:ヘッダー 2:データ 8:トレーラー 9:エンド (各120桁)。本番は Shift_JIS・半角カナで出力する。
 */
export const GET = route(async ({ req }) => {
  const batch = new URL(req.url).searchParams.get("batch");
  if (!batch) throw new ApiError(400, "batch を指定してください");
  const rows = await db.select({ p: s.payments, v: s.vendors }).from(s.payments).innerJoin(s.vendors, eq(s.vendors.id, s.payments.vendorId)).where(eq(s.payments.batchCode, batch));
  const targets = rows.filter((r) => r.p.method === "振込");
  if (!targets.length) throw new ApiError(404, "振込対象の支払データがありません");
  if (targets.some((r) => r.p.status === "予定")) throw new ApiError(409, "支払データを確定してから出力してください");
  const payDate = dayjs(targets[0].p.payDate).format("MMDD");
  const lines = [
    "1" + "21" + "0" + N("1234567890", 10) + pad("ﾁﾖﾀﾞｹｲｿｳ(ｶ", 40) + payDate + N("0005", 4) + pad("ﾐﾂﾋﾞｼﾕｰｴﾌｼﾞｴｲ", 15) + N("001", 3) + pad("ﾎﾝﾃﾝ", 15) + "1" + N("1234567", 7) + pad("", 17),
    ...targets.map((r) =>
      "2" + N(r.v.bankCode ?? "", 4) + pad(r.v.bankName ?? "", 15) + N(r.v.branchCode ?? "", 3) + pad(r.v.branchName ?? "", 15) + pad("", 4) +
      (r.v.accountType === "当座" ? "2" : "1") + N(r.v.accountNo ?? "", 7) + pad(r.v.accountName ?? "", 30) + N(r.p.amount, 10) + "0" + pad(r.v.code, 10) + pad("", 10) + pad("", 9)),
    "8" + N(targets.length, 6) + N(targets.reduce((a, r) => a + r.p.amount, 0), 12) + pad("", 101),
    "9" + pad("", 119),
  ];
  await db.transaction(async (tx) => {
    await tx.update(s.payments).set({ status: "送信済" }).where(eq(s.payments.batchCode, batch));
    await logIntegration(tx, { system: "FBANK", direction: "送信", kind: "総合振込 (全銀)", status: "正常", count: targets.length, message: batch });
  });
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="zengin_${batch}.txt"` },
  });
}, { roles: ["ga_mgr", "ops"] });
