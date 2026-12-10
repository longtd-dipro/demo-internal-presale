import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";

const Body = z.object({ current: z.string().min(1), next: z.string().min(8, "8文字以上で入力してください") });

/** パスワード変更 (全ユーザーが自分のパスワードを変更可) */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  const u = await db.query.employees.findFirst({ where: eq(schema.employees.id, user.id) });
  if (!u || !(await bcrypt.compare(v.current, u.passwordHash))) throw new ApiError(400, "現在のパスワードが正しくありません");
  await db.update(schema.employees).set({ passwordHash: await bcrypt.hash(v.next, 10) }).where(eq(schema.employees.id, user.id));
  return { ok: true };
});
