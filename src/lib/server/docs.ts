import "server-only";
import { z } from "zod";
import { CORE_FIELDS, docAmount, docKind } from "@/lib/doc-kinds";
import { ApiError } from "./api";

export const DocBody = z.object({
  kind: z.string().min(1).max(40),
  values: z.record(z.string(), z.unknown()),
  lines: z.array(z.record(z.string(), z.unknown())).max(500).default([]),
});

/** 画面の入力値を documents の列と data(JSON) に振り分け、必須チェックと金額計算を行う */
export function splitDoc(kindKey: string, values: Record<string, unknown>, lines: Record<string, unknown>[]) {
  const k = docKind(kindKey);
  if (!k) throw new ApiError(400, "不明な帳票種別です");
  for (const f of k.fields) if (f.required && (values[f.name] === undefined || values[f.name] === null || values[f.name] === "")) throw new ApiError(400, `${f.label}を入力してください`);
  const data: Record<string, unknown> = {};
  for (const f of k.fields) if (!CORE_FIELDS.includes(f.name)) data[f.name] = values[f.name] ?? null;
  const cleanLines = lines.filter((l) => Object.values(l).some((v) => v !== null && v !== "" && v !== 0));
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    k,
    row: {
      kind: k.key,
      title: String(values.title ?? "").trim() || k.label,
      docDate: (values.docDate as string) || null,
      orderId: num(values.orderId),
      vendorId: num(values.vendorId),
      amount: docAmount(k, cleanLines, Number(values.amount ?? 0) || 0),
      data,
      lines: cleanLines,
    },
  };
}
