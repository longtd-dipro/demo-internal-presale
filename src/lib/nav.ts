/**
 * サイドメニュー — 画面モック「モックの目次(全画面へ移動)」の 15 グループ / 157 画面に準拠。
 * 実装済みの画面は実画面へ、未実装の画面は /screens/[no] (基本設計書の機能一覧) へ遷移する。
 */
import catalog from "./screens.json";

export type Badge = "approval" | "attendance" | "inspection";
export type NavLeaf = { no?: number; href: string; label: string; badge?: Badge; badgeTone?: "o" | "g"; plus?: string; implemented: boolean };
export type NavNode = { key: string; label: string; icon: string; href?: string; items?: NavLeaf[] };
export type ScreenDef = { name: string; type: string; desc: string; features: string[] };

export const SCREENS = catalog.screens as Record<string, ScreenDef>;
export const VIEW = catalog.view as Record<string, string | number>;

/** 画面No. → 実装済み画面の URL (詳細画面はサンプルレコードを表示) */
export const ROUTE: Record<number, string> = {
  1: "/login", 2: "/dashboard", 3: "/dashboard", 4: "/dashboard/admin", 5: "/dashboard/admin", 6: "/dashboard/profit", 105: "/approvals",
  7: "/buildings", 8: "/buildings/1", 9: "/deals", 10: "/deals/1", 11: "/estimates", 12: "/estimates/1",
  13: "/orders", 14: "/orders/1?tab=info", 15: "/orders/1?tab=budget", 16: "/purchase-orders/3", 17: "/purchase-orders/2", 18: "/purchase-orders/1",
  19: "/orders/1?tab=billing", 20: "/orders/1?tab=cost", 21: "/orders/1?tab=purchase", 22: "/orders/1?tab=budget", 23: "/budget-history", 24: "/budget-history/2", 25: "/orders/1?tab=forecast", 26: "/orders/1?tab=budget",
  27: "/docs/rfq", 28: "/docs/client_order", 29: "/meetings", 30: "/orders/1?tab=meetings", 31: "/orders/1?tab=meetings", 32: "/orders/1?tab=meetings",
  84: "/designs", 85: "/designs?id=1", 86: "/docs/client_order", 87: "/docs/client_order?id=1",
  33: "/purchase-orders", 34: "/purchase-orders", 35: "/purchase-orders", 36: "/orders", 37: "/orders/1",
  38: "/inspections", 39: "/inspections", 40: "/reports/inspection_checklist", 41: "/docs/offset", 42: "/payments", 43: "/batch/payment_mail", 44: "/docs/payment_voucher",
  45: "/docs/payment_change", 46: "/batch/payment_auto", 47: "/reports/payment_list", 48: "/reports/payment_notice",
  49: "/expenses", 50: "/expenses", 51: "/expenses", 52: "/expenses", 53: "/expenses", 54: "/expenses", 55: "/expenses", 56: "/expenses", 57: "/expenses", 58: "/expenses",
  59: "/batch/expense_data", 60: "/reports/expense_transfer", 61: "/batch/expense_journal", 62: "/batch/expense_notice", 63: "/batch/expense_next",
  64: "/batch/payreq_data", 65: "/reports/payreq_transfer", 66: "/batch/payreq_journal", 67: "/batch/payreq_next",
  68: "/attendance", 69: "/docs/partner_attendance", 70: "/reports/attendance_checklist", 71: "/reports/site_attendance", 72: "/reports/site_attendance/1", 73: "/batch/attendance_journal",
  74: "/inventory", 75: "/docs/stock_request", 76: "/docs/stock_request", 77: "/docs/stock_request", 78: "/reports/stock_checklist", 79: "/docs/equip_receipt", 80: "/docs/equip_request",
  81: "/reports/equip_checklist", 82: "/inventory/stocktake", 83: "/inventory/stocktake",
  88: "/invoices", 93: "/batch/densai", 94: "/reports/ar_ap", 95: "/batch/completion", 96: "/batch/closing", 97: "/invoices", 98: "/orders/1?tab=billing", 99: "/invoices",
  100: "/batch/densai_settle", 101: "/reports/receipt_schedule", 102: "/reports/invoice_receipt", 103: "/docs/transfer_voucher",
  89: "/docs/law40", 90: "/docs/law40?id=3", 91: "/docs/quality", 92: "/docs/quality?id=4",
  106: "/vendors", 107: "/vendors/1", 108: "/vendors", 109: "/vendors/1", 110: "/vendors", 111: "/vendors/9", 112: "/vendors", 113: "/vendors/11", 114: "/docs/rfq", 115: "/docs/pay_condition_change",
  104: "/reports/external_export",
  116: "/masters?cat=unit", 117: "/masters?cat=unit", 118: "/masters?cat=item", 119: "/masters?cat=item", 120: "/masters?cat=account", 121: "/masters?cat=account",
  122: "/masters?cat=tmpl", 123: "/masters?cat=tmpl", 124: "/masters?cat=bank", 125: "/masters?cat=bank", 126: "/masters?cat=payterm", 127: "/masters?cat=payterm",
  128: "/masters?cat=equipment", 129: "/masters?cat=equipment", 130: "/employees", 131: "/employees", 132: "/masters/departments", 133: "/masters/departments",
  134: "/masters/roles", 135: "/masters/roles", 136: "/masters?cat=worktype", 137: "/masters?cat=worktype", 138: "/masters?cat=detail", 139: "/masters?cat=detail",
  140: "/masters?cat=product", 141: "/masters?cat=product", 142: "/masters?cat=wagerank", 143: "/masters?cat=wagerank", 144: "/masters?cat=wage", 145: "/masters?cat=wage",
  146: "/masters?cat=recog", 147: "/masters?cat=recog", 148: "/masters?cat=azbil_item", 149: "/masters?cat=azbil_item", 150: "/masters?cat=azbil_delivery", 151: "/masters?cat=azbil_delivery",
  152: "/masters?cat=market", 153: "/masters?cat=area",
  154: "/mobile?sc=154", 155: "/mobile?sc=155", 156: "/mobile?sc=156", 157: "/mobile?sc=157",
};

const GROUP_ICON: Record<string, string> = {
  "共通・ダッシュボード": "dash", "営業(商談)情報": "sales", "受注・実行予算": "works", "会議・設計依頼・注文書": "meeting", "発注・工事照会": "buy",
  "検収・支払": "inspect", "経費・申請書": "expense", "経費精算・支払依頼の処理": "batch", "出面": "clock", "在庫": "stock",
  "請求・入金・決算": "acct", "帳簿・品質管理": "quality", "取引先": "partner", "マスタ・データ出力": "master", "スマートフォン": "phone",
};
const BADGE: Record<number, [Badge, "o" | "g"]> = { 105: ["approval", "o"], 68: ["attendance", "o"], 38: ["inspection", "g"] };
const PLUS: Record<number, string> = { 9: "/deals?new=1", 11: "/estimates?new=1", 55: "/expenses?new=1" };

export const NAV: NavNode[] = [
  { key: "flow", label: "業務フロー（全体像）", icon: "home", href: "/flow" },
  ...(catalog.groups as [string, number[]][]).map(([group, nos], gi) => ({
    key: `g${gi}`,
    label: group,
    icon: GROUP_ICON[group] ?? "master",
    items: nos.map((no) => ({
      no,
      href: ROUTE[no] ?? `/screens/${no}`,
      label: SCREENS[no]?.name ?? `No.${no}`,
      implemented: !!ROUTE[no],
      ...(BADGE[no] ? { badge: BADGE[no][0], badgeTone: BADGE[no][1] } : {}),
      ...(PLUS[no] ? { plus: PLUS[no] } : {}),
    })),
  })),
  {
    key: "eta", label: "追加機能 (ETA)", icon: "plus",
    items: [
      { href: "/closing", label: "売上月締", implemented: true },
      { href: "/docs/add_estimate", label: "追加工事の見積", implemented: true },
      { href: "/docs/sol_meeting", label: "SOL会議 議事録", implemented: true },
      { href: "/batch/azbil_data", label: "アズビル専用発注データ作成", implemented: true },
      { href: "/docs/trade_application", label: "新規取引申請書", implemented: true },
      { href: "/reports/stock_order_status", label: "在庫発注状況", implemented: true },
      { href: "/reports/cost_transfer", label: "在庫原価振替一覧", implemented: true },
      { href: "/reports/ar_list", label: "売掛金一覧", implemented: true },
      { href: "/reports/sales_list", label: "売上一覧", implemented: true },
      { href: "/reports/export_history", label: "データ出力履歴", implemented: true },
      { href: "/docs/pw_request", label: "パスワード再発行リクエスト", implemented: true },
    ],
  },
  { key: "integrations", label: "外部連携ログ", icon: "swap", href: "/integrations" },
];

const pathOf = (href: string) => href.split("?")[0];

/**
 * 現在の URL に対応するメニュー。同じ URL に複数の画面が割り当てられている場合は
 * ① path + query 完全一致 ② path 一致 ③ 前方一致 の順で最初の 1 件を選ぶ。
 * /screens/[no] は画面No.で一致させる。
 */
export function findNav(pathname: string, search = "") {
  const full = pathname + (search ? `?${search}` : "");
  const all: { group: NavNode; leaf?: NavLeaf; href: string }[] = [];
  for (const g of NAV) {
    if (g.href) all.push({ group: g, href: g.href });
    for (const it of g.items ?? []) all.push({ group: g, leaf: it, href: it.href });
  }
  const tab = new URLSearchParams(search).get("tab");
  const spec = pathname.match(/^\/screens\/(\d+)$/);
  if (spec) return all.find((x) => x.leaf?.no === Number(spec[1])) ?? null;
  return (
    all.find((x) => x.href === full) ??
    all.find((x) => pathOf(x.href) === pathname && (!x.href.includes("?") || (tab && x.href.includes(`tab=${tab}`)))) ??
    all.find((x) => pathOf(x.href) === pathname) ??
    all.filter((x) => pathname.startsWith(pathOf(x.href) + "/")).sort((a, b) => b.href.length - a.href.length)[0] ??
    null
  );
}
