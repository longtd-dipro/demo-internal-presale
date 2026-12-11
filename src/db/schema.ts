/**
 * 千代田計装 基幹システム — DB スキーマ (PostgreSQL / Drizzle ORM)
 * 基本設計書「DB概要 テーブル一覧」(t_xxx) をベースに、プロトタイプ範囲で正規化したもの。
 */
import {
  pgTable, serial, integer, bigint, varchar, text, boolean, date, timestamp, jsonb, numeric, index, uniqueIndex,
} from "drizzle-orm/pg-core";

const money = (name: string) => bigint(name, { mode: "number" }).notNull().default(0);
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ───────── マスタ系 ───────── */

/** t_Department 部門マスタ */
export const departments = pgTable("departments", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  parentId: integer("parent_id"),
  active: boolean("active").notNull().default(true),
});

/** t_Employee 従業員マスタ (ログインユーザー) */
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(), // 社員コード = ログインID
  name: varchar("name", { length: 100 }).notNull(),
  kana: varchar("kana", { length: 100 }),
  departmentId: integer("department_id").references(() => departments.id),
  position: varchar("position", { length: 50 }), // 役職 (部長/課長/課員…)
  role: varchar("role", { length: 30 }).notNull(), // 権限グループ (lib/permissions.ts)
  email: varchar("email", { length: 200 }),
  wageRank: varchar("wage_rank", { length: 10 }),
  passwordHash: varchar("password_hash", { length: 200 }).notNull(),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
});

/** 汎用マスタ: 単位/消費税/工種/費目/科目/銀行/支払条件/市場/地域 など (t_TaxMaster, t_WorkType, t_CostItem, t_Account, t_Bank …) */
export const masterItems = pgTable("master_items", {
  id: serial("id").primaryKey(),
  category: varchar("category", { length: 30 }).notNull(),
  code: varchar("code", { length: 30 }).notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  extra: jsonb("extra").$type<Record<string, string | number>>().notNull().default({}),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  updatedAt: updated(),
}, (t) => [uniqueIndex("master_cat_code").on(t.category, t.code)]);

/** t_Vendor 取引先マスタ (得意先・仕入先・協力会社を統合) */
export const vendors = pgTable("vendors", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  kana: varchar("kana", { length: 200 }),
  kind: varchar("kind", { length: 20 }).notNull(), // 得意先 / 仕入先 / 協力会社
  status: varchar("status", { length: 20 }).notNull().default("仮登録"), // 仮登録 / 審査中 / 本登録 / 取引停止
  zip: varchar("zip", { length: 10 }),
  address: varchar("address", { length: 300 }),
  tel: varchar("tel", { length: 30 }),
  contact: varchar("contact", { length: 100 }),
  closingDay: varchar("closing_day", { length: 20 }).default("末日"),
  payDay: varchar("pay_day", { length: 20 }).default("翌月末"),
  payMethod: varchar("pay_method", { length: 20 }).default("振込"),
  bankCode: varchar("bank_code", { length: 4 }),
  bankName: varchar("bank_name", { length: 100 }),
  branchCode: varchar("branch_code", { length: 3 }),
  branchName: varchar("branch_name", { length: 100 }),
  accountType: varchar("account_type", { length: 10 }).default("普通"),
  accountNo: varchar("account_no", { length: 10 }),
  accountName: varchar("account_name", { length: 100 }), // 口座名義 (半角カナ)
  creditLimit: money("credit_limit"),
  creditRank: varchar("credit_rank", { length: 5 }),
  btob: boolean("btob").notNull().default(false),
  salesType: varchar("sales_type", { length: 20 }), // 営業種別: 引合営業 / 提案営業
  nda: varchar("nda", { length: 10 }).notNull().default("要確認"), // NDA確認: 確認済 / 要確認
  antisocial: varchar("antisocial", { length: 10 }).notNull().default("未確認"), // 反社チェック: 未確認 / 確認済 / 要確認
  creditReview: text("credit_review"), // 与信・反社確認結果 (TDB資料 等)
  lastTradeAt: date("last_trade_at", { mode: "string" }),
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
});

/* ───────── 営業 ───────── */

/** t_Building 建物台帳 */
export const buildings = pgTable("buildings", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  address: varchar("address", { length: 300 }),
  use: varchar("use", { length: 50 }), // 用途
  area: varchar("area", { length: 50 }), // エリア/営業所
  floors: varchar("floors", { length: 50 }),
  builtYear: integer("built_year"),
  ownerId: integer("owner_id").references(() => vendors.id), // 施主
  staffId: integer("staff_id").references(() => employees.id), // CKC窓口担当
  maintContract: boolean("maint_contract").notNull().default(false),
  nextMaint: varchar("next_maint", { length: 100 }),
  equipment: text("equipment"), // 主要設備
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
});

/** t_Negotiation 商談 */
export const deals = pgTable("deals", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  kind: varchar("kind", { length: 20 }).notNull().default("新規"), // 新規/更新/メンテ
  stage: varchar("stage", { length: 20 }).notNull().default("引合"), // 引合/提案中/見積提出/受注/失注
  rank: varchar("rank", { length: 2 }).notNull().default("B"), // 受注確度 A/B/C
  buildingId: integer("building_id").references(() => buildings.id),
  customerId: integer("customer_id").references(() => vendors.id),
  staffId: integer("staff_id").references(() => employees.id),
  departmentId: integer("department_id").references(() => departments.id), // 施工担当部署
  amountList: money("amount_list"), // 定価
  amountNet: money("amount_net"), // 仕切
  amountCost: money("amount_cost"), // 原価
  startDate: date("start_date", { mode: "string" }),
  targetDate: date("target_date", { mode: "string" }), // 受注目標日
  salesMonth: varchar("sales_month", { length: 7 }), // 売上時期 YYYY-MM
  keyman: varchar("keyman", { length: 200 }),
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
});

/** t_Estimate 見積書(台帳) */
export const estimates = pgTable("estimates", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(), // 自動採番
  dealId: integer("deal_id").references(() => deals.id),
  title: varchar("title", { length: 200 }).notNull(),
  issueDate: date("issue_date", { mode: "string" }).notNull(),
  validUntil: date("valid_until", { mode: "string" }),
  isValid: boolean("is_valid").notNull().default(true), // 有効見積 → 商談金額へ反映
  submitTo: varchar("submit_to", { length: 200 }),
  attention: varchar("attention", { length: 100 }),
  amountList: money("amount_list"),
  amountNet: money("amount_net"),
  amountCost: money("amount_cost"),
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済/差戻し
  staffId: integer("staff_id").references(() => employees.id),
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
});

export const estimateItems = pgTable("estimate_items", {
  id: serial("id").primaryKey(),
  estimateId: integer("estimate_id").notNull().references(() => estimates.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull().default(0),
  name: varchar("name", { length: 200 }).notNull(),
  spec: varchar("spec", { length: 200 }),
  qty: numeric("qty", { precision: 12, scale: 2 }).notNull().default("1"),
  unit: varchar("unit", { length: 10 }).default("式"),
  listPrice: money("list_price"),
  netPrice: money("net_price"),
  costPrice: money("cost_price"),
});

/** t_DesignRequest 設計依頼書 */
export const designRequests = pgTable("design_requests", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  dealId: integer("deal_id").references(() => deals.id),
  title: varchar("title", { length: 200 }).notNull(),
  requesterId: integer("requester_id").references(() => employees.id),
  assigneeId: integer("assignee_id").references(() => employees.id),
  requestDate: date("request_date", { mode: "string" }).notNull(),
  dueDate: date("due_date", { mode: "string" }),
  status: varchar("status", { length: 20 }).notNull().default("依頼中"), // 依頼中/受付/作成中/確認待ち/完了
  content: text("content"),
  result: text("result"), // 対応結果 (設計 → 営業)
  nasPath: varchar("nas_path", { length: 300 }), // 成果物 NAS Path
  acceptedAt: timestamp("accepted_at", { withTimezone: true }), // 設計 受付日時
  createdAt: created(),
});

/* ───────── 受注・実行予算 ───────── */

/** t_Order 受注台帳 (工事台帳) */
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 30 }).notNull().unique(), // 受注No.
  name: varchar("name", { length: 200 }).notNull(), // 工事名称
  dealId: integer("deal_id").references(() => deals.id),
  customerId: integer("customer_id").references(() => vendors.id),
  buildingId: integer("building_id").references(() => buildings.id),
  salesId: integer("sales_id").references(() => employees.id),
  managerId: integer("manager_id").references(() => employees.id), // 工事担当
  departmentId: integer("department_id").references(() => departments.id),
  kind: varchar("kind", { length: 20 }).notNull().default("改修"), // 新築/改修/更新/保守/メンテ
  contractAmount: money("contract_amount"), // 受注金額(税抜)
  orderBudget: money("order_budget"), // 受注時予算(営業)
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  contractDate: date("contract_date", { mode: "string" }),
  progress: integer("progress").notNull().default(0), // 進捗率 %
  completion: varchar("completion", { length: 10 }).notNull().default("未成"), // 未成/完成
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済/差戻し
  recognition: varchar("recognition", { length: 20 }).default("工事完成基準"),
  regType: varchar("reg_type", { length: 20 }).notNull().default("新規受注"), // 新規受注 / 追加工事 / 既存予算変更
  parentOrderId: integer("parent_order_id"), // 追加工事の元工事
  clientPoNo: varchar("client_po_no", { length: 50 }), // 客先注文番号
  clientPoPath: varchar("client_po_path", { length: 300 }), // 客先注文書 NAS Path
  poMatch: varchar("po_match", { length: 10 }).notNull().default("未照合"), // 注文書照合: 未照合 / 一致 / 差異あり
  poMatchNote: varchar("po_match_note", { length: 300 }),
  ackReturned: boolean("ack_returned").notNull().default(false), // 注文請書 返送済
  completedDate: date("completed_date", { mode: "string" }), // 竣工日
  site: varchar("site", { length: 300 }), // 現場住所
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("orders_completion").on(t.completion)]);

/** t_ExecutionBudget 実行予算 (版管理・承認フロー付) */
export const budgets = pgTable("budgets", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済/差戻し
  reason: varchar("reason", { length: 300 }),
  total: money("total"),
  createdBy: integer("created_by").references(() => employees.id),
  createdAt: created(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
}, (t) => [uniqueIndex("budget_order_ver").on(t.orderId, t.version)]);

export const budgetItems = pgTable("budget_items", {
  id: serial("id").primaryKey(),
  budgetId: integer("budget_id").notNull().references(() => budgets.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull().default(0),
  workType: varchar("work_type", { length: 50 }).notNull(), // 工種
  costItem: varchar("cost_item", { length: 50 }).notNull(), // 費目 (材料費/外注費/労務費/経費)
  description: varchar("description", { length: 200 }),
  vendorId: integer("vendor_id").references(() => vendors.id),
  qty: numeric("qty", { precision: 12, scale: 2 }).notNull().default("1"),
  unit: varchar("unit", { length: 10 }).default("式"),
  unitPrice: money("unit_price"),
  amount: money("amount"),
});

/* ───────── 発注・検収 ───────── */

/** t_PurchaseOrder 発注伝票 (工事発注/機器発注/アズビル発注) */
export const purchaseOrders = pgTable("purchase_orders", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  orderId: integer("order_id").notNull().references(() => orders.id),
  vendorId: integer("vendor_id").notNull().references(() => vendors.id),
  kind: varchar("kind", { length: 20 }).notNull(), // 工事発注/機器発注/アズビル発注
  costItem: varchar("cost_item", { length: 50 }).notNull().default("外注費"),
  title: varchar("title", { length: 200 }).notNull(),
  issueDate: date("issue_date", { mode: "string" }).notNull(),
  deliveryDate: date("delivery_date", { mode: "string" }),
  amount: money("amount"),
  taxRate: integer("tax_rate").notNull().default(10),
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済/差戻し
  sendStatus: varchar("send_status", { length: 20 }).notNull().default("未送信"), // BtoB/WebEDI 送信: 未送信/送信済/エラー/対象外
  specialNote: text("special_note"), // 特記事項
  sentMethod: varchar("sent_method", { length: 20 }), // 注文書送付方法: BtoB / WebEDI / PDF / 紙
  sentAt: date("sent_at", { mode: "string" }),
  ackStatus: varchar("ack_status", { length: 10 }).notNull().default("未受領"), // 注文請書: 未受領 / 受領済
  ackDate: date("ack_date", { mode: "string" }),
  ackPath: varchar("ack_path", { length: 300 }), // 注文請書 NAS Path
  jobNo: varchar("job_no", { length: 30 }), // アズビル JOB 専用注文番号
  answeredDelivery: date("answered_delivery", { mode: "string" }), // アズビル 回答納期
  arrangedAt: date("arranged_at", { mode: "string" }), // 手配結果 確定日
  createdBy: integer("created_by").references(() => employees.id),
  createdAt: created(),
});

export const purchaseOrderItems = pgTable("purchase_order_items", {
  id: serial("id").primaryKey(),
  poId: integer("po_id").notNull().references(() => purchaseOrders.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull().default(0),
  name: varchar("name", { length: 200 }).notNull(),
  spec: varchar("spec", { length: 200 }),
  qty: numeric("qty", { precision: 12, scale: 2 }).notNull().default("1"),
  unit: varchar("unit", { length: 10 }).default("式"),
  unitPrice: money("unit_price"),
  amount: money("amount"),
});

/** t_ProgressClaim 出来高査定(検収) */
export const inspections = pgTable("inspections", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  poId: integer("po_id").notNull().references(() => purchaseOrders.id),
  inspectMonth: varchar("inspect_month", { length: 7 }).notNull(), // 検収年月 YYYY-MM
  inspectDate: date("inspect_date", { mode: "string" }).notNull(),
  rate: integer("rate").notNull().default(100), // 出来高率(累計 %)
  amount: money("amount"), // 今回検収額(税抜)
  status: varchar("status", { length: 20 }).notNull().default("検収済"), // 未検収/検収済/取消済
  source: varchar("source", { length: 20 }).notNull().default("手入力"), // 手入力/BtoB取込
  vendorInvoiceAmount: bigint("vendor_invoice_amount", { mode: "number" }), // 仕入先請求額 (税抜)
  matchStatus: varchar("match_status", { length: 10 }).notNull().default("未照合"), // 請求書照合: 未照合 / 照合済 / 差異あり
  matchNote: varchar("match_note", { length: 300 }),
  matchedBy: integer("matched_by").references(() => employees.id),
  matchedAt: timestamp("matched_at", { withTimezone: true }),
  paymentId: integer("payment_id"),
  createdBy: integer("created_by").references(() => employees.id),
  createdAt: created(),
});

/* ───────── 出面 ───────── */

/** t_Attendance 出面管理 */
export const attendances = pgTable("attendances", {
  id: serial("id").primaryKey(),
  employeeId: integer("employee_id").notNull().references(() => employees.id),
  orderId: integer("order_id").notNull().references(() => orders.id),
  workDate: date("work_date", { mode: "string" }).notNull(),
  hours: numeric("hours", { precision: 5, scale: 2 }).notNull().default("0"),
  overtime: numeric("overtime", { precision: 5, scale: 2 }).notNull().default("0"),
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済
  note: varchar("note", { length: 200 }),
  closed: boolean("closed").notNull().default(false), // 月締め済
}, (t) => [uniqueIndex("att_emp_order_date").on(t.employeeId, t.orderId, t.workDate)]);

/* ───────── 請求・入金・支払 ───────── */

/** t_Invoice 請求書 */
export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  orderId: integer("order_id").notNull().references(() => orders.id),
  customerId: integer("customer_id").references(() => vendors.id),
  title: varchar("title", { length: 200 }).notNull(),
  issueDate: date("issue_date", { mode: "string" }).notNull(),
  dueDate: date("due_date", { mode: "string" }).notNull(),
  amount: money("amount"), // 税抜
  tax: money("tax"),
  received: money("received"), // 入金済額
  status: varchar("status", { length: 20 }).notNull().default("未発行"), // 依頼中/差戻し/未発行/発行済/一部入金/入金済
  kind: varchar("kind", { length: 20 }).notNull().default("出来高請求"), // 出来高請求 / 完工請求
  requestedBy: integer("requested_by").references(() => employees.id), // 請求依頼者 (営業)
  acceptedBy: integer("accepted_by").references(() => employees.id), // 受付 (業務)
  rejectReason: varchar("reject_reason", { length: 300 }),
  nasPath: varchar("nas_path", { length: 300 }), // 請求書 NAS Path
  note: text("note"),
  closingId: integer("closing_id"), // 売上月締 (sales_closings)
  createdAt: created(),
});

/** 売上月締 (月単位で発行済請求を確定し会計へ連携) */
export const salesClosings = pgTable("sales_closings", {
  id: serial("id").primaryKey(),
  month: varchar("month", { length: 7 }).notNull().unique(), // YYYY-MM
  status: varchar("status", { length: 10 }).notNull().default("締め済"), // 締め済 / 連携確認済
  invoiceCount: integer("invoice_count").notNull().default(0),
  amount: money("amount"), // 売上 (税抜)
  closedBy: integer("closed_by").references(() => employees.id),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
  linkCheckedBy: integer("link_checked_by").references(() => employees.id),
  linkCheckedAt: timestamp("link_checked_at", { withTimezone: true }),
  linkNote: varchar("link_note", { length: 300 }),
});

/** t_FBankReceived / t_PaymentReceived 入金 (FBANK 取込プール + 消込) */
export const receipts = pgTable("receipts", {
  id: serial("id").primaryKey(),
  receivedDate: date("received_date", { mode: "string" }).notNull(),
  payerName: varchar("payer_name", { length: 200 }).notNull(), // 振込依頼人名
  amount: money("amount"),
  method: varchar("method", { length: 20 }).notNull().default("振込"), // 振込/でんさい/相殺
  source: varchar("source", { length: 20 }).notNull().default("FBANK"), // FBANK/手入力
  invoiceId: integer("invoice_id").references(() => invoices.id), // 単一請求への消込 (旧) — 配賦は receipt_allocations
  status: varchar("status", { length: 10 }).notNull().default("未消込"), // 未消込 / 配賦済 / 消込済
  noticePath: varchar("notice_path", { length: 300 }), // 顧客支払通知書 NAS URL
  note: varchar("note", { length: 200 }),
  matchedAt: timestamp("matched_at", { withTimezone: true }),
  createdAt: created(),
});

/** 入金の配賦 (1 入金 → 複数請求) */
export const receiptAllocations = pgTable("receipt_allocations", {
  id: serial("id").primaryKey(),
  receiptId: integer("receipt_id").notNull().references(() => receipts.id, { onDelete: "cascade" }),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id),
  amount: money("amount"),
});

/** t_PaymentData 支払データ (全銀フォーマットで FBANK へ) */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  batchCode: varchar("batch_code", { length: 20 }).notNull(),
  vendorId: integer("vendor_id").notNull().references(() => vendors.id),
  payDate: date("pay_date", { mode: "string" }).notNull(),
  amount: money("amount"), // 税込支払額
  fee: money("fee"),
  method: varchar("method", { length: 20 }).notNull().default("振込"),
  status: varchar("status", { length: 20 }).notNull().default("予定"), // 予定/確定/送信済/支払済
  bankResult: varchar("bank_result", { length: 300 }), // 銀行の振込結果 (確認記録)
  paidAt: date("paid_at", { mode: "string" }),
  createdAt: created(),
});

/* ───────── 経費・申請書 ───────── */

/** t_ExpenseClaim / t_AdvancePayment / t_PaymentRequest を種別で統合 */
export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  kind: varchar("kind", { length: 20 }).notNull(), // 旅費交通費/交際費/経費精算/仮払申請/支払依頼
  employeeId: integer("employee_id").notNull().references(() => employees.id),
  orderId: integer("order_id").references(() => orders.id), // 現場経費の場合
  title: varchar("title", { length: 200 }).notNull(),
  applyDate: date("apply_date", { mode: "string" }).notNull(),
  amount: money("amount"),
  status: varchar("status", { length: 20 }).notNull().default("下書き"), // 下書き/承認待ち/承認済/差戻し/支払済
  note: text("note"),
  payee: varchar("payee", { length: 200 }), // スポット支払先
  advanceId: integer("advance_id"), // 仮払消込: 対象の仮払申請
  payMethod: varchar("pay_method", { length: 10 }), // 支給方法: 振込 / 現金
  paidAt: date("paid_at", { mode: "string" }), // 支給日 (支給実績)
  settledAt: timestamp("settled_at", { withTimezone: true }), // 仮払の差額精算 完了日時
  settleNote: varchar("settle_note", { length: 300 }), // 返金 / 追加支給の確認記録
  attachments: jsonb("attachments").$type<{ name: string; type: string; size: number; data?: string }[]>().notNull().default([]),
  createdAt: created(),
});

export const expenseItems = pgTable("expense_items", {
  id: serial("id").primaryKey(),
  expenseId: integer("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
  useDate: date("use_date", { mode: "string" }).notNull(),
  account: varchar("account", { length: 50 }).notNull(), // 勘定科目
  description: varchar("description", { length: 200 }).notNull(),
  amount: money("amount"),
  receipt: boolean("receipt").notNull().default(true),
});

/* ───────── 在庫 ───────── */

/** t_Inventory 在庫 */
export const inventoryItems = pgTable("inventory_items", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  maker: varchar("maker", { length: 100 }),
  category: varchar("category", { length: 20 }).notNull().default("一般"), // 一般/アズビル
  unit: varchar("unit", { length: 10 }).notNull().default("個"),
  location: varchar("location", { length: 50 }).notNull().default("本社倉庫"),
  qty: integer("qty").notNull().default(0),
  unitPrice: money("unit_price"),
  minQty: integer("min_qty").notNull().default(0),
  updatedAt: updated(),
});

export const inventoryMoves = pgTable("inventory_moves", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id").notNull().references(() => inventoryItems.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 10 }).notNull(), // 入庫/出庫/棚卸
  qty: integer("qty").notNull(),
  orderId: integer("order_id").references(() => orders.id), // 出庫先現場 → 原価振替
  moveDate: date("move_date", { mode: "string" }).notNull(),
  note: varchar("note", { length: 200 }),
  confirmed: boolean("confirmed").notNull().default(false), // 入出庫チェックリストの確認済
  status: varchar("status", { length: 10 }).notNull().default("確定"), // 入庫: 検品待ち / 確定 / 要確認
  inspectResult: varchar("inspect_result", { length: 10 }), // 検品結果: 良品 / 要確認
  createdBy: integer("created_by").references(() => employees.id),
  createdAt: created(),
});

/* ───────── 会議 (品質・工程) ───────── */

/** t_MeetingProgress 会議管理 */
export const meetings = pgTable("meetings", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 30 }).notNull(), // 着工会議/技術検討・予算会議/進捗会議/完了・報告会議
  planDate: date("plan_date", { mode: "string" }),
  heldDate: date("held_date", { mode: "string" }),
  status: varchar("status", { length: 20 }).notNull().default("予定"), // 予定/完了
  attendees: varchar("attendees", { length: 300 }),
  minutes: text("minutes"),
  createdAt: created(),
});

/* ───────── 承認ワークフロー ───────── */

/** t_ApprovalPending 承認申請 (共通) */
export const approvalRequests = pgTable("approval_requests", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  targetType: varchar("target_type", { length: 30 }).notNull(), // estimate/order/budget/po/expense/attendance
  targetId: integer("target_id").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  summary: varchar("summary", { length: 300 }),
  amount: money("amount"),
  orderId: integer("order_id").references(() => orders.id),
  payload: jsonb("payload").$type<Record<string, unknown>>(), // 例: 出面の対象レコードID群
  applicantId: integer("applicant_id").notNull().references(() => employees.id),
  status: varchar("status", { length: 20 }).notNull().default("承認待ち"), // 承認待ち/承認済/差戻し
  currentStep: integer("current_step").notNull().default(1),
  createdAt: created(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => [index("apr_target").on(t.targetType, t.targetId)]);

/** t_ApprovalRouteDetail に従って展開された承認ステップ */
export const approvalSteps = pgTable("approval_steps", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").notNull().references(() => approvalRequests.id, { onDelete: "cascade" }),
  seq: integer("seq").notNull(),
  label: varchar("label", { length: 50 }).notNull(), // 例: 技術部 課長
  approverRoles: varchar("approver_roles", { length: 200 }).notNull(), // カンマ区切りの権限グループ
  status: varchar("status", { length: 20 }).notNull().default("未着手"), // 未着手/承認待ち/承認済/差戻し
  actedBy: integer("acted_by").references(() => employees.id),
  comment: varchar("comment", { length: 500 }),
  actedAt: timestamp("acted_at", { withTimezone: true }),
});

/* ───────── 共通 (掲示板・コメント・履歴・連携ログ) ───────── */

/** t_Bulletin 掲示板 */
export const bulletins = pgTable("bulletins", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body"),
  important: boolean("important").notNull().default(false),
  authorId: integer("author_id").references(() => employees.id),
  postedBy: varchar("posted_by", { length: 50 }),
  createdAt: created(),
});

/** t_Comment コメント (レコード単位) */
export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  targetType: varchar("target_type", { length: 30 }).notNull(),
  targetId: integer("target_id").notNull(),
  userId: integer("user_id").notNull().references(() => employees.id),
  body: text("body").notNull(),
  createdAt: created(),
}, (t) => [index("cmt_target").on(t.targetType, t.targetId)]);

/** t_History 履歴管理(共通) — 変更内容を JSON で保持 */
export const histories = pgTable("histories", {
  id: serial("id").primaryKey(),
  tableName: varchar("table_name", { length: 50 }).notNull(),
  recordId: integer("record_id").notNull(),
  action: varchar("action", { length: 20 }).notNull(), // 登録/更新/削除/申請/承認/差戻し
  diff: jsonb("diff").$type<Record<string, unknown>>(),
  userId: integer("user_id").references(() => employees.id),
  createdAt: created(),
}, (t) => [index("hist_target").on(t.tableName, t.recordId)]);

/** t_CSVLog / t_FBankLog / t_GalileoptLog 連携ログ */
export const integrationLogs = pgTable("integration_logs", {
  id: serial("id").primaryKey(),
  system: varchar("system", { length: 50 }).notNull(), // Galileopt/BtoB/WebEDI/X'sion/FBANK/OneGate/LINE WORKS
  direction: varchar("direction", { length: 10 }).notNull(), // 送信/受信
  kind: varchar("kind", { length: 50 }).notNull(), // 例: 仕訳CSV, 発注API
  status: varchar("status", { length: 10 }).notNull(), // 正常/エラー
  count: integer("count").notNull().default(0),
  message: varchar("message", { length: 500 }),
  createdAt: created(),
});

/* ───────── 汎用帳票 (注文書・法40条帳簿・品質記録・伝票・依頼書 など) ───────── */

/** 帳票種別ごとの項目は src/lib/doc-kinds.ts で定義し、値は data (JSON) に保持する */
export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  kind: varchar("kind", { length: 40 }).notNull(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  title: varchar("title", { length: 300 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("下書き"),
  docDate: date("doc_date", { mode: "string" }),
  orderId: integer("order_id").references(() => orders.id),
  vendorId: integer("vendor_id").references(() => vendors.id),
  amount: money("amount"),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  lines: jsonb("lines").$type<Record<string, unknown>[]>().notNull().default([]),
  locked: boolean("locked").notNull().default(false),
  createdBy: integer("created_by").references(() => employees.id),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [index("doc_kind").on(t.kind)]);
