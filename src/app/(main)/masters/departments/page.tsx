import { Card } from "antd";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireAccess } from "@/lib/server/session";
import { PageHeader } from "@/components/ui";
import DeptTable from "./table";

/** SC132・133 部署マスタ (承認ルートの条件・組織変更に対応) */
export default async function DepartmentsPage() {
  await requireAccess("/masters");
  const rows = (await db.execute<{ id: number; code: string; name: string; active: boolean; members: string }>(sql`select d.id, d.code, d.name, d.active, (select count(*) from employees e where e.department_id = d.id) members from departments d order by d.code`)).rows;
  return (<><PageHeader title="部署マスタ" sc="SC132・133" desc="部門・組織情報。組織変更のたびに更新し、承認ルートの条件として使用します。" /><Card styles={{ body: { padding: 0 } }}><DeptTable rows={rows.map((r) => ({ ...r, members: Number(r.members) }))} /></Card></>);
}
