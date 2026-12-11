import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, idOf, notFound, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { EmpBody } from "@/lib/server/employee";

const Body = z.union([
  z.object({ action: z.literal("update"), values: EmpBody.partial() }),
  z.object({ action: z.enum(["unlock", "deactivate", "activate", "reset"]) }),
]);

/** 社員の更新 / ロック解除 / アカウント停止・再開 / パスワード初期化 */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const id = idOf(params.id);
  const v = await body(req, Body);
  const e = await db.query.employees.findFirst({ where: eq(s.employees.id, id) });
  if (!e) throw notFound("社員");
  if (v.action !== "update" && id === user.id) throw new ApiError(400, "自分自身のアカウントは操作できません");
  const bcrypt = (await import("bcryptjs")).default;
  const patch =
    v.action === "update" ? v.values
    : v.action === "unlock" ? { lockedAt: null, failedAttempts: 0 }
    : v.action === "deactivate" ? { active: false }
    : v.action === "activate" ? { active: true }
    : { passwordHash: await bcrypt.hash("password", 10), lockedAt: null, failedAttempts: 0 };
  await db.update(s.employees).set(patch).where(eq(s.employees.id, id));
  await writeHistory(db, "employee", id, { update: "更新", unlock: "ロック解除", deactivate: "アカウント停止", activate: "アカウント再開", reset: "パスワード初期化" }[v.action], user.id);
  return { ok: true };
}, { roles: ["ga_mgr"] });

/** アカウント削除 (取引・申請の履歴がある場合は停止のみ) */
export const DELETE = route<{ id: string }>(async ({ user, params }) => {
  const id = idOf(params.id);
  if (id === user.id) throw new ApiError(400, "自分自身のアカウントは削除できません");
  try {
    await db.delete(s.employees).where(eq(s.employees.id, id));
  } catch {
    throw new ApiError(409, "申請・出面などの履歴があるため削除できません。「アカウント停止」を使用してください");
  }
  await writeHistory(db, "employee", id, "削除", user.id);
  return { ok: true };
}, { roles: ["ga_mgr"] });
