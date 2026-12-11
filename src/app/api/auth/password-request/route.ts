import { NextResponse } from "next/server";
import { z } from "zod";
import dayjs from "dayjs";
import { db, schema as s } from "@/db";
import { nextCode } from "@/lib/server/audit";

const Body = z.object({ loginId: z.string().trim().min(1).max(30), message: z.string().max(500).optional() });

/** ログイン画面: パスワード再発行リクエスト (未ログインで利用) → 管理者が「パスワード再発行リクエスト」で対応 */
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => ({})));
  if (!p.success) return NextResponse.json({ error: "ログインIDを入力してください" }, { status: 400 });
  await db.transaction(async (tx) => {
    const code = await nextCode(tx, "documents", "PW");
    await tx.insert(s.documents).values({ kind: "pw_request", code, title: p.data.loginId.toUpperCase(), status: "受付", docDate: dayjs().format("YYYY-MM-DD"), data: { message: p.data.message ?? "" } });
  });
  return NextResponse.json({ ok: true });
}
