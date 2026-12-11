/**
 * 汎用帳票の定義 (ETA 機能開発シート・基本設計書の画面に対応)
 * 値は documents テーブル: title / docDate / orderId / vendorId / amount は列、その他は data(JSON)、明細は lines(JSON)
 */
export type DocFieldType = "text" | "number" | "money" | "date" | "month" | "select" | "textarea" | "switch" | "order" | "vendor" | "customer" | "supplier" | "employee" | "item" | "account";
export type DocField = { name: string; label: string; type?: DocFieldType; options?: string[]; required?: boolean; span?: number; extra?: string };
export type DocLineCol = { key: string; title: string; type?: "text" | "number" | "money" | "select" | "date"; options?: string[] | "item" | "account" | "employee"; width?: number };
export type DocKind = {
  key: string;
  label: string;
  group: string;
  sc: number[]; // 基本設計書の画面No.
  eta: number[]; // ETA 機能開発シートの No.
  prefix: string;
  desc: string;
  fields: DocField[];
  lines?: { cols: DocLineCol[]; amount?: { qty: string; price: string } | { sum: string } };
  list: { key: string; title: string; money?: boolean }[];
  approval?: boolean; // 承認ワークフロー対象
  statuses?: string[]; // 手動で切り替える状態 (承認なしの帳票)
  action?: { key: string; label: string; confirm: string; when: string[] }; // 業務処理 (在庫出庫など)
  followUp?: { key: "receive"; label: string; confirm: string; when: string[]; to: string }; // 後続の確認 (受渡確認など)
  export?: boolean; // Excel/CSV 出力
};

/** 列として保持する項目 */
export const CORE_FIELDS = ["title", "docDate", "orderId", "vendorId", "amount"];

export const DOC_KINDS: DocKind[] = [
  {
    key: "client_order", label: "注文書管理", group: "会議・設計依頼・注文書", sc: [28, 86, 87], eta: [171, 174, 175], prefix: "CO",
    desc: "客先から受領した注文書の PDF 保管・金額照合・ステータス管理。受注金額と照合し差異があれば警告します。",
    fields: [
      { name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "工事 (受注)", type: "order", required: true },
      { name: "vendorId", label: "客先", type: "customer" }, { name: "docDate", label: "受領日", type: "date" }, { name: "amount", label: "注文金額 (税抜)", type: "money" },
      { name: "clientNo", label: "客先注文番号" }, { name: "match", label: "金額照合", type: "select", options: ["未照合", "一致", "差異あり"] },
      { name: "file", label: "注文書ファイル (PDF)", span: 24, extra: "Shelter (NAS) に保管されたファイル名" }, { name: "note", label: "備考", type: "textarea", span: 24 },
    ],
    list: [{ key: "orderName", title: "工事" }, { key: "vendorName", title: "客先" }, { key: "clientNo", title: "客先注文番号" }, { key: "docDate", title: "受領日" }, { key: "amount", title: "注文金額", money: true }, { key: "match", title: "照合" }],
    statuses: ["未受領", "受領済", "照合済"],
  },
  {
    key: "rfq", label: "見積依頼書", group: "会議・設計依頼・注文書", sc: [27, 114], eta: [], prefix: "RQ",
    desc: "協力会社への見積依頼書を作成・管理。建設業法上の必要項目を含み、Excel で出力します。",
    fields: [
      { name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "工事 (受注)", type: "order" }, { name: "vendorId", label: "依頼先", type: "supplier", required: true },
      { name: "docDate", label: "依頼日", type: "date" }, { name: "dueDate", label: "回答期限", type: "date" },
      { name: "scope", label: "工事範囲・条件", type: "textarea", span: 24 },
    ],
    lines: { cols: [{ key: "name", title: "品名・作業内容", width: 240 }, { key: "spec", title: "仕様" }, { key: "qty", title: "数量", type: "number", width: 90 }, { key: "unit", title: "単位", width: 80 }] },
    list: [{ key: "vendorName", title: "依頼先" }, { key: "orderName", title: "工事" }, { key: "docDate", title: "依頼日" }, { key: "dueDate", title: "回答期限" }],
    statuses: ["作成中", "依頼済", "回答済"], export: true,
  },
  {
    key: "add_estimate", label: "追加工事の見積", group: "営業(商談)情報", sc: [], eta: [861], prefix: "AE",
    desc: "受注後に発生した追加工事の見積を作成し、承認後に客先へ提示します。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "工事 (受注)", type: "order", required: true }, { name: "docDate", label: "見積日", type: "date" }, { name: "reason", label: "追加理由", type: "textarea", span: 24 }],
    lines: { cols: [{ key: "name", title: "名称", width: 240 }, { key: "qty", title: "数量", type: "number", width: 90 }, { key: "unit", title: "単位", width: 80 }, { key: "unitPrice", title: "単価", type: "money", width: 140 }], amount: { qty: "qty", price: "unitPrice" } },
    list: [{ key: "orderName", title: "工事" }, { key: "docDate", title: "見積日" }, { key: "amount", title: "見積金額", money: true }],
    approval: true,
  },
  {
    key: "law40", label: "法40条の帳簿", group: "帳簿・品質管理", sc: [89, 90], eta: [809, 810, 812], prefix: "L40",
    desc: "建設業法第40条の3 に定める帳簿。受注情報から注文者・契約金額・工期を自動入力します (監査用に PDF 出力)。",
    fields: [
      { name: "orderId", label: "工事 (受注)", type: "order", required: true, extra: "選択すると注文者・金額・工期を自動入力" }, { name: "title", label: "工事名", required: true },
      { name: "vendorId", label: "注文者", type: "customer" }, { name: "amount", label: "請負代金 (税抜)", type: "money" }, { name: "docDate", label: "契約日", type: "date" },
      { name: "startDate", label: "着工", type: "date" }, { name: "endDate", label: "完成", type: "date" }, { name: "deliveryDate", label: "引渡日", type: "date" },
      { name: "sub", label: "下請負人 (主な協力会社)", span: 12 }, { name: "subAmount", label: "下請代金", type: "money" }, { name: "remarks", label: "備考", type: "textarea", span: 24 },
    ],
    list: [{ key: "orderName", title: "工事" }, { key: "vendorName", title: "注文者" }, { key: "amount", title: "請負代金", money: true }, { key: "startDate", title: "着工" }, { key: "endDate", title: "完成" }],
    statuses: ["作成中", "確定"], export: true,
  },
  {
    key: "quality", label: "品質・工程管理", group: "帳簿・品質管理", sc: [91, 92], eta: [487, 489, 815, 817, 820], prefix: "QC",
    desc: "安全パトロール・品質検査・工程確認の記録。着工会議〜完了報告会の実施確認、是正処置の管理を行います。",
    fields: [
      { name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "工事 (受注)", type: "order", required: true }, { name: "docDate", label: "実施日", type: "date", required: true },
      { name: "category", label: "区分", type: "select", options: ["安全パトロール", "品質検査", "工程確認", "是正確認"] }, { name: "inspector", label: "実施者", type: "employee" },
      { name: "result", label: "判定", type: "select", options: ["良好", "要是正", "是正済"] }, { name: "findings", label: "指摘事項", type: "textarea", span: 24 }, { name: "measures", label: "是正処置", type: "textarea", span: 24 },
    ],
    list: [{ key: "orderName", title: "工事" }, { key: "category", title: "区分" }, { key: "docDate", title: "実施日" }, { key: "result", title: "判定" }],
    statuses: ["記録中", "是正中", "完了"],
  },
  {
    key: "payment_voucher", label: "支払伝票入力", group: "検収・支払", sc: [44], eta: [231], prefix: "PV",
    desc: "現場に直接関係しない支払 (本社経費など) の伝票を起票します。支払データ作成時に合算されます。",
    fields: [{ name: "title", label: "摘要", required: true, span: 24 }, { name: "vendorId", label: "支払先", type: "vendor", required: true }, { name: "docDate", label: "支払予定日", type: "date", required: true }],
    lines: { cols: [{ key: "account", title: "勘定科目", type: "select", options: "account", width: 160 }, { key: "description", title: "内容" }, { key: "amount", title: "金額", type: "money", width: 140 }], amount: { sum: "amount" } },
    list: [{ key: "vendorName", title: "支払先" }, { key: "docDate", title: "支払予定日" }, { key: "amount", title: "金額", money: true }],
    approval: true,
  },
  {
    key: "payment_change", label: "支払変更", group: "検収・支払", sc: [45], eta: [232], prefix: "PC",
    desc: "支払データ作成後に支払金額・支払日などを変更します。変更は承認後に反映されます。",
    fields: [
      { name: "title", label: "件名", required: true, span: 24 }, { name: "vendorId", label: "支払先", type: "vendor", required: true }, { name: "docDate", label: "変更後 支払日", type: "date" },
      { name: "before", label: "変更前 金額", type: "money" }, { name: "amount", label: "変更後 金額", type: "money" }, { name: "reason", label: "変更理由", type: "textarea", span: 24 },
    ],
    list: [{ key: "vendorName", title: "支払先" }, { key: "before", title: "変更前", money: true }, { key: "amount", title: "変更後", money: true }, { key: "docDate", title: "支払日" }],
    approval: true,
  },
  {
    key: "offset", label: "相殺入力", group: "検収・支払", sc: [41], eta: [], prefix: "OF",
    desc: "取引先に対する買掛金と、自社が持つ債権 (立替金・仮払金・売掛金) を相殺します。",
    fields: [
      { name: "title", label: "件名", required: true, span: 24 }, { name: "vendorId", label: "取引先", type: "vendor", required: true }, { name: "docDate", label: "相殺日", type: "date" },
      { name: "payable", label: "買掛金", type: "money" }, { name: "receivable", label: "債権 (売掛金・立替金)", type: "money" }, { name: "amount", label: "相殺額", type: "money" }, { name: "note", label: "備考", type: "textarea", span: 24 },
    ],
    list: [{ key: "vendorName", title: "取引先" }, { key: "payable", title: "買掛金", money: true }, { key: "receivable", title: "債権", money: true }, { key: "amount", title: "相殺額", money: true }],
    approval: true,
  },
  {
    key: "transfer_voucher", label: "振替伝票入力", group: "請求・入金・決算", sc: [103], eta: [428], prefix: "TV",
    desc: "各種自動振替で対応しきれない仕訳を手入力します。借方・貸方の一致をチェックし、Galileopt へ連携します。",
    fields: [{ name: "title", label: "摘要", required: true, span: 24 }, { name: "docDate", label: "伝票日付", type: "date", required: true }, { name: "orderId", label: "工事 (任意)", type: "order" }],
    lines: { cols: [{ key: "debit", title: "借方科目", type: "select", options: "account", width: 150 }, { key: "credit", title: "貸方科目", type: "select", options: "account", width: 150 }, { key: "description", title: "内容" }, { key: "amount", title: "金額", type: "money", width: 140 }], amount: { sum: "amount" } },
    list: [{ key: "docDate", title: "伝票日付" }, { key: "orderName", title: "工事" }, { key: "amount", title: "金額", money: true }],
    approval: true,
  },
  {
    key: "stock_request", label: "在庫出荷依頼書", group: "在庫", sc: [75, 76, 77], eta: [542, 543, 544, 546, 548], prefix: "SR",
    desc: "倉庫の在庫品を現場へ出庫する依頼。払出申請 → 承認 → 倉庫で出庫実行 (在庫減算・工事原価へ振替) → 現場で受渡確認。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "出庫先の工事", type: "order", required: true }, { name: "docDate", label: "出庫希望日", type: "date" }],
    lines: { cols: [{ key: "itemId", title: "品目", type: "select", options: "item", width: 280 }, { key: "qty", title: "数量", type: "number", width: 100 }] },
    list: [{ key: "orderName", title: "出庫先" }, { key: "docDate", title: "出庫希望日" }],
    approval: true, action: { key: "issue", label: "出庫実行 (原価振替)", confirm: "在庫から出庫し、工事原価へ振り替えますか?", when: ["承認済"] },
    followUp: { key: "receive", label: "受渡確認 (現場で受取)", confirm: "現場で品物を受け取ったことを確認しますか?", when: ["完了"], to: "受領確認" },
  },
  {
    key: "equip_request", label: "機器出荷依頼書", group: "在庫", sc: [80], eta: [554, 555, 556, 557, 558], prefix: "ER",
    desc: "福岡倉庫に預けている入庫品を現場へ送る依頼書。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "送り先の工事", type: "order", required: true }, { name: "docDate", label: "出荷希望日", type: "date" }, { name: "from", label: "出荷元", type: "select", options: ["福岡倉庫", "本社倉庫"] }, { name: "to", label: "送り先住所", span: 12 }],
    lines: { cols: [{ key: "name", title: "機器名", width: 260 }, { key: "model", title: "型番" }, { key: "qty", title: "数量", type: "number", width: 90 }] },
    list: [{ key: "orderName", title: "送り先" }, { key: "from", title: "出荷元" }, { key: "docDate", title: "出荷希望日" }],
    statuses: ["依頼中", "出荷済", "受領確認"],
  },
  {
    key: "equip_receipt", label: "入庫リスト", group: "在庫", sc: [79], eta: [552], prefix: "IR",
    desc: "メーカー・仕入先から入庫した機器・部材の一覧。発注と照合し、保管場所を管理します。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "vendorId", label: "仕入先", type: "supplier" }, { name: "orderId", label: "工事", type: "order" }, { name: "docDate", label: "入庫日", type: "date", required: true }, { name: "location", label: "保管場所", type: "select", options: ["福岡倉庫", "本社倉庫", "現場仮置き"] }],
    lines: { cols: [{ key: "name", title: "品名", width: 260 }, { key: "model", title: "型番" }, { key: "qty", title: "数量", type: "number", width: 90 }] },
    list: [{ key: "vendorName", title: "仕入先" }, { key: "orderName", title: "工事" }, { key: "docDate", title: "入庫日" }, { key: "location", title: "保管場所" }],
    statuses: ["入庫済", "出荷済"],
  },
  {
    key: "partner_attendance", label: "出面入力（協力会社）", group: "出面", sc: [69], eta: [453, 456], prefix: "PA",
    desc: "協力業者の工数を記録します (従業員が入力)。承認後、外注工数として現場出面に集計されます。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "orderId", label: "工事", type: "order", required: true }, { name: "vendorId", label: "協力会社", type: "supplier", required: true }, { name: "docDate", label: "作業日", type: "date", required: true }],
    lines: { cols: [{ key: "worker", title: "作業者名", width: 200 }, { key: "job", title: "職種", width: 140 }, { key: "hours", title: "時間", type: "number", width: 90 }, { key: "overtime", title: "残業", type: "number", width: 90 }] },
    list: [{ key: "orderName", title: "工事" }, { key: "vendorName", title: "協力会社" }, { key: "docDate", title: "作業日" }, { key: "workers", title: "人数" }],
    approval: true,
  },
  {
    key: "sol_meeting", label: "SOL会議 議事録", group: "会議・設計依頼・注文書", sc: [], eta: [881], prefix: "SM",
    desc: "SOL営業の会議 (着工・点検報告など) の実施記録と議事録を作成します。",
    fields: [{ name: "title", label: "会議名", required: true, span: 24 }, { name: "orderId", label: "工事", type: "order" }, { name: "docDate", label: "開催日", type: "date", required: true }, { name: "place", label: "場所" }, { name: "attendees", label: "出席者", span: 24 }, { name: "minutes", label: "議事録", type: "textarea", span: 24 }, { name: "decisions", label: "決定事項", type: "textarea", span: 24 }],
    list: [{ key: "orderName", title: "工事" }, { key: "docDate", title: "開催日" }, { key: "place", title: "場所" }],
    statuses: ["作成中", "確定"],
  },
  {
    key: "trade_application", label: "新規取引申請書", group: "取引先", sc: [], eta: [798], prefix: "TA",
    desc: "新規取引先との取引開始を申請します。取引先マスタの内容を申請書へ自動転記します。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "vendorId", label: "取引先", type: "vendor", required: true }, { name: "docDate", label: "申請日", type: "date" }, { name: "amount", label: "年間取引見込額", type: "money" }, { name: "reason", label: "取引理由", type: "textarea", span: 24 }],
    list: [{ key: "vendorName", title: "取引先" }, { key: "docDate", title: "申請日" }, { key: "amount", title: "取引見込額", money: true }],
    approval: true,
  },
  {
    key: "pay_condition_change", label: "支払条件変更依頼書", group: "取引先", sc: [115], eta: [], prefix: "PCR",
    desc: "規定外の支払条件・回収条件の申請・承認を行います。",
    fields: [{ name: "title", label: "件名", required: true, span: 24 }, { name: "vendorId", label: "取引先", type: "vendor", required: true }, { name: "current", label: "現在の条件" }, { name: "next", label: "変更後の条件" }, { name: "reason", label: "理由", type: "textarea", span: 24 }],
    list: [{ key: "vendorName", title: "取引先" }, { key: "current", title: "現在" }, { key: "next", title: "変更後" }],
    approval: true,
  },
  {
    key: "pw_request", label: "パスワード再発行リクエスト", group: "マスタ・データ出力", sc: [], eta: [6], prefix: "PW",
    desc: "ログイン画面から送信されたパスワード再発行のリクエスト。管理者が対応します。",
    fields: [{ name: "title", label: "ログインID", required: true }, { name: "message", label: "連絡事項", type: "textarea", span: 24 }],
    list: [{ key: "docDate", title: "受付日" }, { key: "message", title: "連絡事項" }],
    statuses: ["受付", "対応済"],
  },
];

export const docKind = (key: string) => DOC_KINDS.find((k) => k.key === key);

/** 明細から金額を計算 */
export function docAmount(k: DocKind, lines: Record<string, unknown>[], fallback = 0) {
  const a = k.lines?.amount;
  if (!a) return fallback;
  if ("sum" in a) return Math.round(lines.reduce((s, l) => s + Number(l[a.sum] ?? 0), 0));
  return Math.round(lines.reduce((s, l) => s + Number(l[a.qty] ?? 0) * Number(l[a.price] ?? 0), 0));
}
