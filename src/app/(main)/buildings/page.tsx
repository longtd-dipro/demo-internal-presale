import { desc, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { options } from "@/lib/server/queries";
import BuildingsClient from "./client";

/** SC07 建物台帳 */
export default async function BuildingsPage() {
  await requireUser();
  const [rows, opts] = await Promise.all([
    db.select({ b: s.buildings, owner: s.vendors.name, staff: s.employees.name, deals: sql<number>`(select count(*) from deals d where d.building_id = ${s.buildings.id})`.mapWith(Number) })
      .from(s.buildings).leftJoin(s.vendors, eq(s.vendors.id, s.buildings.ownerId)).leftJoin(s.employees, eq(s.employees.id, s.buildings.staffId)).orderBy(desc(s.buildings.code)),
    options(),
  ]);
  return <BuildingsClient rows={rows.map((r) => ({ ...r.b, owner: r.owner, staff: r.staff, deals: r.deals }))} opts={opts} />;
}
