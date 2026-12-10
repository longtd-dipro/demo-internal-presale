import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Role } from "@/lib/permissions";

export const SESSION_COOKIE = "koji_session";
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-secret-change-me-please-32chars!!");

export type SessionUser = { id: number; code: string; name: string; role: Role; dept: string; position: string };

export async function createSession(u: SessionUser) {
  const token = await new SignJWT({ ...u }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("12h").sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 12 });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function verifyToken(token?: string): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export async function getSession() {
  return verifyToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Server Component 用: 未ログインならログイン画面へ */
export async function requireUser() {
  const u = await getSession();
  if (!u) redirect("/login");
  return u;
}

export async function loadUser(id: number) {
  return db.query.employees.findFirst({ where: eq(schema.employees.id, id) });
}

/** 画面単位の権限チェック (基本設計書「権限」シート) */
export async function requireAccess(path: string) {
  const { canAccess } = await import("@/lib/permissions");
  const u = await requireUser();
  if (!canAccess(u.role, path)) redirect("/forbidden");
  return u;
}
