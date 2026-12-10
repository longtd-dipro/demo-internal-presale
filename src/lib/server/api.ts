import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getSession, type SessionUser } from "./session";
import type { Role } from "@/lib/permissions";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (args: { req: Request; user: SessionUser; params: P }) => Promise<unknown>;

/** 認証・権限・例外処理をまとめた Route Handler ラッパー */
export function route<P = Record<string, string>>(handler: Handler<P>, opts: { roles?: Role[] } = {}) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const user = await getSession();
      if (!user) throw new ApiError(401, "ログインが必要です");
      if (opts.roles && user.role !== "admin" && !opts.roles.includes(user.role)) throw new ApiError(403, "この操作の権限がありません");
      const params = (await ctx?.params) ?? ({} as P);
      const result = await handler({ req, user, params });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "入力内容に誤りがあります", issues: e.issues }, { status: 400 });
      // PostgreSQL 一意制約違反 (コード重複など) → 409
      const pgCode = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code;
      if (pgCode === "23505") return NextResponse.json({ error: "同じコードのデータが既に存在します" }, { status: 409 });
      if (pgCode === "23503") return NextResponse.json({ error: "関連するデータが存在しないか、使用中のため処理できません" }, { status: 409 });
      console.error(e);
      return NextResponse.json({ error: "サーバーエラーが発生しました" }, { status: 500 });
    }
  };
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  return schema.parse(await req.json());
}

export const idOf = (v: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "IDが不正です");
  return n;
};

export const notFound = (what = "データ") => new ApiError(404, `${what}が見つかりません`);
