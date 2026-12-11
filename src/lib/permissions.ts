/**
 * 権限グループ (基本設計書「権限」シートの 27 役職を 10 グループに集約したプロトタイプ版)
 */
export const ROLES = {
  admin: "システム管理者",
  exec: "役員",
  ga_mgr: "総務部 課長以上",
  ga: "総務部 課員",
  ops: "業務課",
  sales_mgr: "営業部 課長以上",
  sales: "営業部 課員",
  ss: "SS部",
  tech_mgr: "技術部 課長以上",
  tech: "技術部 課員",
} as const;
export type Role = keyof typeof ROLES;

/** メニュー(画面)ごとに閲覧可能な権限グループ。未定義 = 全員 */
export const SCREEN_ACCESS: Record<string, Role[]> = {
  "/dashboard/admin": ["admin", "exec", "ga_mgr", "ga", "ops"],
  "/dashboard/profit": ["admin", "exec", "ga_mgr", "sales_mgr", "tech_mgr"],
  "/payments": ["admin", "ga_mgr", "ga", "ops"],
  "/invoices": ["admin", "exec", "ga_mgr", "ga", "ops", "sales_mgr", "sales", "tech_mgr"],
  "/masters": ["admin", "exec", "ga_mgr", "ga", "ops", "sales_mgr", "tech_mgr"],
  "/integrations": ["admin", "ga_mgr", "ga", "ops"],
  "/closing": ["admin", "exec", "ga_mgr", "ga", "ops"],
};

/** マスタ等の編集権限 */
export const EDIT_MASTER: Role[] = ["admin", "ga_mgr"];

export function canAccess(role: Role, path: string) {
  if (role === "admin") return true;
  const key = Object.keys(SCREEN_ACCESS).find((k) => path === k || path.startsWith(k + "/"));
  return !key || SCREEN_ACCESS[key].includes(role);
}

/** ログイン後のホーム (権限に応じたダッシュボード) */
export function homeOf(role: Role) {
  if (["ga_mgr", "ga", "ops"].includes(role)) return "/dashboard/admin";
  if (role === "exec") return "/dashboard/profit";
  return "/dashboard";
}
