import bcrypt from "bcryptjs";
import { db, schema as s } from "@/db";
import { body, route } from "@/lib/server/api";
import { writeHistory } from "@/lib/server/audit";
import { EmpBody } from "@/lib/server/employee";

/** 社員登録 (初期パスワード: password — 初回ログイン後に変更) */
export const POST = route(async ({ req, user }) => {
  const v = await body(req, EmpBody);
  const [e] = await db.insert(s.employees).values({ ...v, passwordHash: await bcrypt.hash("password", 10) }).returning({ id: s.employees.id });
  await writeHistory(db, "employee", e.id, "登録", user.id, { code: v.code });
  return e;
}, { roles: ["ga_mgr"] });
