import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { createSession } from "@/lib/server/session";
import { homeOf, type Role } from "@/lib/permissions";

const MAX_FAIL = 5;
const Body = z.object({ loginId: z.string().min(1), password: z.string().min(1) });

/** ログイン (SC01): ID/パスワード認証・5回失敗でロック */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "ログインIDとパスワードを入力してください" }, { status: 400 });
  const { loginId, password } = parsed.data;

  const u = await db.query.employees.findFirst({ where: eq(schema.employees.code, loginId.trim().toUpperCase()) });
  if (!u || !u.active) return NextResponse.json({ error: "ログインIDまたはパスワードが正しくありません" }, { status: 401 });
  if (u.lockedAt) return NextResponse.json({ error: "アカウントがロックされています。管理者にロック解除を依頼してください。", locked: true }, { status: 423 });

  if (!(await bcrypt.compare(password, u.passwordHash))) {
    const failed = u.failedAttempts + 1;
    await db.update(schema.employees).set({ failedAttempts: failed, lockedAt: failed >= MAX_FAIL ? new Date() : null }).where(eq(schema.employees.id, u.id));
    if (failed >= MAX_FAIL) return NextResponse.json({ error: "アカウントがロックされました。管理者にロック解除を依頼してください。", locked: true }, { status: 423 });
    return NextResponse.json({ error: `ログインIDまたはパスワードが正しくありません (残り${MAX_FAIL - failed}回)` }, { status: 401 });
  }

  await db.update(schema.employees).set({ failedAttempts: 0 }).where(eq(schema.employees.id, u.id));
  const dept = u.departmentId ? await db.query.departments.findFirst({ where: eq(schema.departments.id, u.departmentId) }) : null;
  await createSession({ id: u.id, code: u.code, name: u.name, role: u.role as Role, dept: dept?.name ?? "", position: u.position ?? "" });
  return NextResponse.json({ ok: true, home: homeOf(u.role as Role) });
}
