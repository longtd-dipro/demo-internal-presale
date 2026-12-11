import { z } from "zod";
import { db, schema as s } from "@/db";
import { body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";

const Body = z.object({ receivedDate: z.string(), payerName: z.string().trim().min(1).max(200), amount: z.number().int().positive(), method: z.enum(["振込", "手形", "でんさい", "相殺", "現金"]), note: z.string().max(200).optional() });

/** 入金入力 (手入力): 手形・でんさいの期日入金など FBANK 以外の入金 */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  const [r] = await db.insert(s.receipts).values({ receivedDate: v.receivedDate, payerName: v.payerName, amount: v.amount, method: v.method, source: "手入力" }).returning();
  await writeHistory(db, "receipt", r.id, "登録", user.id, v);
  return r;
}, { roles: ["ops", "ga_mgr", "ga"] });
