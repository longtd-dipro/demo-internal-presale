import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { EDIT_MASTER } from "@/lib/permissions";
import MastersClient from "./client";

/** SC116〜153 マスタ管理 */
export default async function MastersPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const user = await requireAccess("/masters");
  const [items, emps] = await Promise.all([
    db.select().from(s.masterItems).orderBy(asc(s.masterItems.category), asc(s.masterItems.sortOrder)),
    db.select({ e: s.employees, dept: s.departments.name }).from(s.employees).leftJoin(s.departments, eq(s.departments.id, s.employees.departmentId)).orderBy(s.employees.code),
  ]);
  const { cat } = await searchParams;
  return <MastersClient key={cat ?? "unit"} initialCat={cat} items={items} employees={emps.map((r) => ({ id: r.e.id, code: r.e.code, name: r.e.name, dept: r.dept, position: r.e.position, role: r.e.role, locked: !!r.e.lockedAt, email: r.e.email }))}
    canEdit={user.role === "admin" || EDIT_MASTER.includes(user.role)} />;
}
