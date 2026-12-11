import type { Field } from "@/components/FormModal";
import type { Options } from "@/lib/server/queries";

export const buildingFields = (o: Options): Field[] => [
  { name: "code", label: "建物IDNo.", required: true, span: 8 }, { name: "name", label: "建物名称", required: true, span: 16 },
  { name: "address", label: "所在地", span: 24 }, { name: "use", label: "建物用途", type: "select", options: ["オフィス", "病院", "化学工場", "研究施設", "物流倉庫", "複合施設", "庁舎", "上下水道", "大学"], span: 8 },
  { name: "floors", label: "規模 (階数)", span: 8 }, { name: "builtYear", label: "竣工年", type: "number", span: 8 },
  { name: "ownerId", label: "施主", type: "select", options: o.customers, span: 12 }, { name: "staffId", label: "CKC窓口担当", type: "select", options: o.employees, span: 12 },
  { name: "area", label: "エリア/営業所", type: "select", options: ["本社", "横浜営業所", "大宮営業所"], span: 8 }, { name: "maintContract", label: "メンテ契約", type: "switch", span: 4 },
  { name: "nextMaint", label: "次回点検", span: 12 }, { name: "equipment", label: "主要設備", type: "textarea", span: 24 }, { name: "note", label: "備考", type: "textarea", span: 24 },
];

export const DEAL_STAGES = ["引合", "提案中", "見積提出", "受注", "失注"];
export const dealFields = (o: Options): Field[] => [
  { name: "name", label: "商談名", required: true, span: 24 },
  { name: "kind", label: "商談種別", type: "select", options: ["新規", "更新", "メンテ"], required: true, span: 8 },
  { name: "stage", label: "商談ステージ", type: "select", options: DEAL_STAGES, required: true, span: 8 },
  { name: "rank", label: "受注確度", type: "select", options: ["A", "B", "C"], required: true, span: 8 },
  { name: "customerId", label: "商談先 (客先)", type: "select", options: o.customers, span: 12 }, { name: "buildingId", label: "建物", type: "select", options: o.buildings, span: 12 },
  { name: "staffId", label: "CKC営業担当", type: "select", options: o.employees, span: 12 }, { name: "departmentId", label: "施工担当部署", type: "select", options: o.departments, span: 12 },
  { name: "amountList", label: "商談金額 (定価)", type: "money", span: 8 }, { name: "amountNet", label: "商談金額 (仕切)", type: "money", span: 8 }, { name: "amountCost", label: "商談金額 (原価)", type: "money", span: 8 },
  { name: "startDate", label: "商談開始日", type: "date", span: 8 }, { name: "targetDate", label: "受注目標日", type: "date", span: 8 }, { name: "salesMonth", label: "売上時期", type: "month", span: 8 },
  { name: "keyman", label: "商流キーマン (社内外)", span: 24 }, { name: "note", label: "メモ", type: "textarea", span: 24 },
];

export const VENDOR_STATUS = ["仮登録", "審査中", "本登録", "取引停止"];
export const vendorFields = (): Field[] => [
  { name: "code", label: "取引先コード", required: true, span: 8 }, { name: "name", label: "取引先名", required: true, span: 16 },
  { name: "kana", label: "フリガナ", span: 12 }, { name: "kind", label: "取引先区分", type: "select", options: ["得意先", "仕入先", "協力会社"], required: true, span: 6 },
  { name: "status", label: "登録状態", type: "select", options: VENDOR_STATUS, required: true, span: 6, extra: "本登録は与信審査の承認で" },
  { name: "zip", label: "郵便番号", span: 6 }, { name: "address", label: "住所", span: 18 }, { name: "tel", label: "電話番号", span: 8 }, { name: "contact", label: "担当者", span: 8 },
  { name: "btob", label: "BtoB 対応", type: "switch", span: 8 },
  { name: "closingDay", label: "締切日", type: "select", options: ["末日", "20日", "15日"], span: 6 }, { name: "payDay", label: "支払日", type: "select", options: ["翌月末", "翌月10日", "翌々月末"], span: 6 },
  { name: "payMethod", label: "支払区分", type: "select", options: ["振込", "でんさい", "相殺"], span: 6 }, { name: "creditRank", label: "与信ランク", type: "select", options: ["A", "B", "C", "D"], span: 6 },
  { name: "creditLimit", label: "与信限度額", type: "money", span: 8 },
  { name: "salesType", label: "営業種別", type: "select", options: ["引合営業", "提案営業"], span: 8 }, { name: "nda", label: "NDA確認", type: "select", options: ["確認済", "要確認"], span: 4 },
  { name: "antisocial", label: "反社チェック", type: "select", options: ["未確認", "確認済", "要確認"], span: 4, extra: "与信申請には確認済が必要" },
  { name: "creditReview", label: "与信・反社確認結果 (TDB資料・確認記録)", type: "textarea", span: 24 },
  { name: "bankCode", label: "銀行コード", span: 4, extra: "入力で銀行名を自動入力" }, { name: "bankName", label: "銀行名", span: 6 }, { name: "branchCode", label: "支店コード", span: 6 },
  { name: "branchName", label: "支店名", span: 6 }, { name: "accountType", label: "預金種目", type: "select", options: ["普通", "当座"], span: 6 }, { name: "accountNo", label: "口座番号", span: 6 },
  { name: "accountName", label: "口座名義 (半角カナ)", span: 12 }, { name: "note", label: "備考", type: "textarea", span: 24 },
];
