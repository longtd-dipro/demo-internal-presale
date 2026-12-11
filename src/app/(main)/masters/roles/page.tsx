import { Card } from "antd";
import { requireAccess } from "@/lib/server/session";
import { ROLES, SCREEN_ACCESS, EDIT_MASTER, type Role } from "@/lib/permissions";
import { PageHeader, Note } from "@/components/ui";
import RoleTable from "./table";

/** SC134・135 権限マスタ: 権限グループと画面アクセス (基本設計書「権限」シートの 27 役職を 10 グループに集約) */
export default async function RolesPage() {
  await requireAccess("/masters");
  const rows = (Object.keys(ROLES) as Role[]).map((r) => ({ key: r, name: ROLES[r], screens: Object.entries(SCREEN_ACCESS).filter(([, rs]) => r === "admin" || rs.includes(r)).map(([p]) => p), editMaster: r === "admin" || EDIT_MASTER.includes(r) }));
  return (<><PageHeader title="権限マスタ" sc="SC134・135" desc="役割・権限の定義と画面・機能ごとのアクセス可否。" /><Note>表に記載のない画面は全グループが閲覧できます。承認権限は承認ルートマスタで設定します。</Note><Card styles={{ body: { padding: 0 } }}><RoleTable rows={rows} /></Card></>);
}
