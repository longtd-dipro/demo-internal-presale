import type { Role } from "@/lib/permissions";

export type TargetType = "estimate" | "order" | "budget" | "po" | "expense" | "attendance";

export const TARGET_LABEL: Record<TargetType, string> = {
  estimate: "見積書", order: "受注登録", budget: "実行予算", po: "発注", expense: "経費・申請書", attendance: "出面",
};

type StepDef = { label: string; roles: Role[] };

/**
 * 承認ルートマスタ (t_ApprovalRoute / t_ApprovalRouteDetail) のプロトタイプ定義。
 * 部門 × 金額条件でルートを決める。本番ではマスタ化し Excel インポートで設定する想定。
 */
export function routeFor(type: TargetType, amount: number): StepDef[] {
  switch (type) {
    case "estimate":
      return amount >= 50_000_000
        ? [{ label: "営業部 課長", roles: ["sales_mgr"] }, { label: "役員", roles: ["exec"] }]
        : [{ label: "営業部 課長", roles: ["sales_mgr"] }];
    case "order":
      return [{ label: "営業部 部長", roles: ["sales_mgr"] }, { label: "業務課 受注確認", roles: ["ops", "ga_mgr"] }];
    case "budget":
      return amount >= 100_000_000
        ? [{ label: "技術部 課長", roles: ["tech_mgr"] }, { label: "総務部 原価管理", roles: ["ga_mgr"] }, { label: "役員", roles: ["exec"] }]
        : [{ label: "技術部 課長", roles: ["tech_mgr"] }, { label: "総務部 原価管理", roles: ["ga_mgr"] }];
    case "po":
      return [{ label: "技術部 課長", roles: ["tech_mgr"] }, { label: "業務課 発注確認", roles: ["ops"] }];
    case "expense":
      return [{ label: "所属長", roles: ["sales_mgr", "tech_mgr", "ga_mgr"] }, { label: "総務課 経理確認", roles: ["ga_mgr", "ga"] }];
    case "attendance":
      return [{ label: "技術部 課長", roles: ["tech_mgr"] }];
  }
}

