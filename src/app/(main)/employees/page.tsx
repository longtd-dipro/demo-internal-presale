import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import EmployeesClient from "./client";

/** SC130〜133 社員マスタ (社員登録・ロック解除・アカウント削除) */
export default async function EmployeesPage() {
  const user = await requireAccess("/masters");
  const [rows, opts] = await Promise.all([
    db.select({ e: s.employees, dept: s.departments.name }).from(s.employees).leftJoin(s.departments, eq(s.departments.id, s.employees.departmentId)).orderBy(s.employees.code),
    options(),
  ]);
  return <EmployeesClient canEdit={["admin", "ga_mgr"].includes(user.role)} departments={opts.departments}
    rows={rows.map(({ e, dept }) => ({ id: e.id, code: e.code, name: e.name, kana: e.kana, departmentId: e.departmentId, dept, position: e.position, role: e.role, email: e.email, wageRank: e.wageRank, active: e.active, locked: !!e.lockedAt, failed: e.failedAttempts }))} />;
}
