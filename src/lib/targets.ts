/** 承認対象 → 画面URL */
export function targetHref(t: { targetType: string; targetId: number; orderId?: number | null }) {
  switch (t.targetType) {
    case "estimate": return `/estimates/${t.targetId}`;
    case "order": return `/orders/${t.targetId}`;
    case "budget": return `/orders/${t.orderId}?tab=budget`;
    case "po": return `/purchase-orders/${t.targetId}`;
    case "expense": return `/expenses?id=${t.targetId}`;
    case "attendance": return `/attendance`;
    default: return "/";
  }
}
