/**
 * サンプルデータ投入 (架空データ)。`npm run db:reset` でスキーマ反映 + 投入。
 * ログイン: 各ユーザー パスワード "password"
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import dayjs from "dayjs";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as s from "./schema";
import { routeFor, type TargetType } from "../lib/approval-routes";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema: s });

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const round = (v: number, u = 1000) => Math.round(v / u) * u;
const d = (s: string) => dayjs(s).format("YYYY-MM-DD");
const TODAY = dayjs();

async function main() {
  console.log("Truncating…");
  await db.execute(sql`truncate table
    approval_steps, approval_requests, comments, histories, integration_logs, bulletins, meetings,
    inventory_moves, inventory_items, expense_items, expenses, payments, receipts, invoices, attendances,
    inspections, purchase_order_items, purchase_orders, budget_items, budgets, orders, design_requests,
    estimate_items, estimates, deals, buildings, vendors, master_items, employees, departments restart identity cascade`);

  /* 部門 */
  const deptRows = await db.insert(s.departments).values([
    { code: "100", name: "役員" },
    { code: "200", name: "総務部 総務課" },
    { code: "210", name: "総務部 業務課" },
    { code: "300", name: "営業部 第一営業課" },
    { code: "310", name: "営業部 SOL営業課" },
    { code: "400", name: "SS部 SS課" },
    { code: "500", name: "技術部 設計課" },
    { code: "510", name: "技術部 工事課" },
    { code: "600", name: "技術管理部" },
  ]).returning();
  const dept = Object.fromEntries(deptRows.map((r) => [r.code, r.id]));

  /* 従業員 (ログインユーザー) */
  const pw = await bcrypt.hash("password", 10);
  const emp = await db.insert(s.employees).values([
    { code: "CK00001", name: "システム 管理者", kana: "システム カンリシャ", departmentId: dept["200"], position: "管理者", role: "admin" },
    { code: "CK10234", name: "山田 太郎", kana: "ヤマダ タロウ", departmentId: dept["300"], position: "課長", role: "sales_mgr" },
    { code: "CK10301", name: "佐藤 美咲", kana: "サトウ ミサキ", departmentId: dept["310"], position: "課員", role: "sales" },
    { code: "CK10422", name: "鈴木 一郎", kana: "スズキ イチロウ", departmentId: dept["300"], position: "課員", role: "sales" },
    { code: "CK20115", name: "高橋 修", kana: "タカハシ オサム", departmentId: dept["500"], position: "課長", role: "tech_mgr" },
    { code: "CK20208", name: "中村 健", kana: "ナカムラ ケン", departmentId: dept["500"], position: "課員", role: "tech" },
    { code: "CK20310", name: "伊藤 翔", kana: "イトウ ショウ", departmentId: dept["510"], position: "課員", role: "tech" },
    { code: "CK20333", name: "渡辺 大輔", kana: "ワタナベ ダイスケ", departmentId: dept["510"], position: "課員", role: "tech" },
    { code: "CK30102", name: "田中 恵", kana: "タナカ メグミ", departmentId: dept["200"], position: "課長", role: "ga_mgr" },
    { code: "CK30150", name: "加藤 翼", kana: "カトウ ツバサ", departmentId: dept["200"], position: "課員", role: "ga" },
    { code: "CK30211", name: "小林 誠", kana: "コバヤシ マコト", departmentId: dept["210"], position: "課員", role: "ops" },
    { code: "CK40101", name: "清水 浩二", kana: "シミズ コウジ", departmentId: dept["400"], position: "課長", role: "ss" },
    { code: "CK90001", name: "千代田 一郎", kana: "チヨダ イチロウ", departmentId: dept["100"], position: "取締役", role: "exec" },
  ].map((e) => ({ ...e, passwordHash: pw, email: `${e.code.toLowerCase()}@example.jp`, wageRank: pick(["A", "B", "C"]) }))).returning();
  const E = Object.fromEntries(emp.map((e) => [e.name.split(" ")[0], e.id])) as Record<string, number>;

  /* 汎用マスタ */
  const M: [string, string, string, Record<string, string | number>?][] = [
    ["unit", "U01", "式"], ["unit", "U02", "台"], ["unit", "U03", "個"], ["unit", "U04", "m"], ["unit", "U05", "人工"], ["unit", "U06", "h"],
    ["tax", "T10", "課税(標準)", { rate: 10, from: "2019-10-01" }], ["tax", "T08", "課税(軽減)", { rate: 8, from: "2019-10-01" }], ["tax", "T00", "非課税", { rate: 0 }],
    ["worktype", "W01", "中央監視設備"], ["worktype", "W02", "自動制御設備"], ["worktype", "W03", "計装配線工事"], ["worktype", "W04", "試運転調整"], ["worktype", "W05", "共通仮設"],
    ["costitem", "C01", "材料費"], ["costitem", "C02", "外注費"], ["costitem", "C03", "労務費"], ["costitem", "C04", "経費"], ["costitem", "C05", "機器費(アズビル)"],
    ["account", "5110", "材料費", { kubun: "原価" }], ["account", "5120", "外注費", { kubun: "原価" }], ["account", "5130", "労務費", { kubun: "原価" }],
    ["account", "7210", "旅費交通費", { kubun: "販管費" }], ["account", "7220", "交際費", { kubun: "販管費" }], ["account", "7230", "会議費", { kubun: "販管費" }], ["account", "7240", "消耗品費", { kubun: "販管費" }],
    ["bank", "0001", "みずほ銀行"], ["bank", "0005", "三菱UFJ銀行"], ["bank", "0009", "三井住友銀行"], ["bank", "0138", "横浜銀行"],
    ["payterm", "P01", "月末締め翌月末振込", { close: "末日", pay: "翌月末" }], ["payterm", "P02", "20日締め翌月10日", { close: "20日", pay: "翌月10日" }], ["payterm", "P03", "月末締め でんさい120日", { close: "末日", pay: "120日後" }],
    ["market", "BLD-OF", "オフィスビル"], ["market", "BLD-HP", "病院"], ["market", "FAC-CH", "化学工場"], ["market", "LOG", "物流倉庫"],
    ["office", "HQ", "本社", { address: "東京都中央区" }], ["office", "YK", "横浜営業所", { address: "神奈川県横浜市" }], ["office", "OM", "大宮営業所", { address: "埼玉県さいたま市" }],
  ];
  await db.insert(s.masterItems).values(M.map(([category, code, name, extra], i) => ({ category, code, name, extra: extra ?? {}, sortOrder: i })));

  /* 取引先 */
  const customers = [
    ["三和不動産(株)", "東京都千代田区丸の内1-1"], ["東邦化学工業(株)", "神奈川県川崎市川崎区"], ["医療法人 港湾会", "神奈川県横浜市西区"],
    ["大宮地所(株)", "埼玉県さいたま市大宮区"], ["関東物流(株)", "千葉県千葉市美浜区"], ["品川開発(株)", "東京都港区港南"], ["筑波精密(株)", "茨城県つくば市"],
    ["新宿リアルティ(株)", "東京都新宿区西新宿"],
  ];
  const partners = [
    ["東和電設(株)", "協力会社", true], ["(株)北辰計装工業", "協力会社", true], ["アズビル(株)", "仕入先", true], ["山下制御システム(株)", "協力会社", false],
    ["丸栄電機商会", "仕入先", false], ["(株)ミナト設備", "協力会社", true], ["日東ケーブル(株)", "仕入先", false], ["(有)光進工業", "協力会社", false],
  ] as const;
  const vend = await db.insert(s.vendors).values([
    ...customers.map(([name, address], i) => ({
      code: String(100100 + i * 7), name, kind: "得意先", status: "本登録", address, tel: `03-${ri(1000, 9999)}-${ri(1000, 9999)}`,
      contact: "ご担当者様", closingDay: "末日", payDay: "翌月末", creditLimit: round(ri(50, 500) * 1_000_000, 1_000_000), creditRank: pick(["A", "A", "B"]),
      lastTradeAt: d(TODAY.subtract(ri(5, 200), "day").toString()),
    })),
    ...partners.map(([name, kind, btob], i) => ({
      code: String(600100 + i * 11), name, kind, status: i === 7 ? "仮登録" : i === 6 ? "審査中" : "本登録", address: pick(["東京都大田区", "神奈川県川崎市", "埼玉県川口市", "東京都江東区"]),
      tel: `03-${ri(1000, 9999)}-${ri(1000, 9999)}`, contact: "営業部", closingDay: pick(["末日", "20日"]), payDay: pick(["翌月末", "翌月10日"]),
      payMethod: i % 4 === 3 ? "でんさい" : "振込", bankCode: pick(["0001", "0005", "0009"]), bankName: pick(["みずほ銀行", "三菱UFJ銀行", "三井住友銀行"]),
      branchCode: String(ri(100, 899)), branchName: pick(["本店", "新宿支店", "川崎支店", "大森支店"]), accountType: "普通", accountNo: String(ri(1000000, 9999999)),
      accountName: ["ﾄｳﾜﾃﾞﾝｾﾂ(ｶ", "ｶ)ﾎｸｼﾝｹｲｿｳｺｳｷﾞﾖｳ", "ｱｽﾞﾋﾞﾙ(ｶ", "ﾔﾏｼﾀｾｲｷﾞﾖｼｽﾃﾑ(ｶ", "ﾏﾙｴｲﾃﾞﾝｷｼﾖｳｶｲ", "ｶ)ﾐﾅﾄｾﾂﾋﾞ", "ﾆﾂﾄｳｹｰﾌﾞﾙ(ｶ", "ﾕ)ｺｳｼﾝｺｳｷﾞﾖｳ"][i],
      btob, creditLimit: 0, lastTradeAt: d(TODAY.subtract(ri(3, 120), "day").toString()),
    })),
  ]).returning();
  const C = vend.filter((v) => v.kind === "得意先");
  const P = vend.filter((v) => v.kind !== "得意先" && v.status === "本登録");
  const azbil = vend.find((v) => v.name.startsWith("アズビル"))!;

  /* 建物台帳 */
  const B = [
    ["丸の内センタービル", "東京都千代田区丸の内", "オフィス", "地上32F/地下4F", 2009, 0],
    ["川崎第二工場", "神奈川県川崎市川崎区", "化学工場", "地上5F", 1998, 1],
    ["横浜みなとみらい病院", "神奈川県横浜市西区", "病院", "地上12F/地下2F", 2012, 2],
    ["さいたま新都心オフィス", "埼玉県さいたま市中央区", "オフィス", "地上18F", 2004, 3],
    ["千葉ロジスティクスセンター", "千葉県千葉市美浜区", "物流倉庫", "地上4F", 2016, 4],
    ["品川駅前複合ビル", "東京都港区港南", "複合施設", "地上28F/地下3F", 2011, 5],
    ["つくば研究所 クリーンルーム棟", "茨城県つくば市", "研究施設", "地上3F", 2001, 6],
    ["新宿西口タワー", "東京都新宿区西新宿", "オフィス", "地上40F/地下5F", 1995, 7],
  ] as const;
  const bld = await db.insert(s.buildings).values(B.map(([name, address, use, floors, builtYear, ci], i) => ({
    code: `B-${String(412 - i * 13).padStart(5, "0")}`, name, address, use, floors, builtYear, ownerId: C[ci].id,
    area: pick(["本社", "横浜営業所", "大宮営業所"]), staffId: pick([E["山田"], E["佐藤"], E["鈴木"]]), maintContract: i % 3 !== 2,
    nextMaint: `${TODAY.add(ri(1, 8), "month").format("YYYY/MM")} 定期点検`, equipment: "中央監視装置 savic-net G5 / DDC コントローラ / VAV", note: builtYear < 2012 ? "竣工後10年超 — 更新提案対象" : null,
  }))).returning();

  /* 商談 */
  const SITES = [
    ["空調自動制御更新工事", 184_500_000, 0, "受注"], ["中央監視設備新設工事", 256_000_000, 1, "受注"], ["BEMS導入工事", 98_400_000, 2, "受注"],
    ["計装設備改修", 62_800_000, 3, "受注"], ["自動制御工事", 141_200_000, 4, "受注"], ["熱源制御更新", 77_600_000, 5, "受注"],
    ["クリーンルーム制御工事", 312_000_000, 6, "受注"], ["BEMS更新", 118_000_000, 7, "見積提出"], ["中央監視盤移設", 24_500_000, 0, "提案中"],
    ["VAV制御改修", 38_200_000, 3, "引合"], ["空調監視更新(第2期)", 66_000_000, 2, "提案中"], ["受変電監視追加", 12_800_000, 1, "失注"],
  ] as const;
  const dealRows = await db.insert(s.deals).values(SITES.map(([n, amt, bi, stage], i) => ({
    code: `D-${2612 - (i > 6 ? 0 : 1)}-${String(i + 1).padStart(4, "0")}`, name: `${bld[bi].name} ${n}`, kind: pick(["新規", "更新", "更新", "メンテ"]), stage,
    rank: stage === "受注" ? "A" : pick(["A", "B", "C"]), buildingId: bld[bi].id, customerId: bld[bi].ownerId, staffId: pick([E["山田"], E["佐藤"], E["鈴木"]]),
    departmentId: dept["500"], amountList: round(amt * 1.28), amountNet: amt, amountCost: round(amt * 0.77),
    startDate: d(TODAY.subtract(ri(60, 400), "day").toString()), targetDate: d(TODAY.add(ri(-200, 180), "day").toString()), salesMonth: TODAY.add(ri(1, 9), "month").format("YYYY-MM"),
  }))).returning();

  /* 見積 */
  const estRows = await db.insert(s.estimates).values(dealRows.map((dl, i) => ({
    code: `KD-${dayjs(dl.startDate!).format("YYMM")}-${String(i + 1).padStart(4, "0")}`, dealId: dl.id, title: dl.name, issueDate: d(dayjs(dl.startDate!).add(20, "day").toString()),
    validUntil: d(dayjs(dl.startDate!).add(110, "day").toString()), isValid: true, submitTo: C.find((c) => c.id === dl.customerId)!.name, attention: "ご担当者様",
    amountList: dl.amountList, amountNet: dl.amountNet, amountCost: dl.amountCost, status: i === 9 ? "下書き" : "承認済", staffId: dl.staffId,
  }))).returning();
  await db.insert(s.estimateItems).values(estRows.flatMap((e) => {
    const parts = [["中央監視装置", "savic-net G5", 0.34], ["自動制御機器", "DDC/センサー類一式", 0.28], ["計装配線工事", "", 0.22], ["試運転調整", "", 0.1], ["諸経費", "", 0.06]] as const;
    return parts.map(([name, spec, r], j) => ({ estimateId: e.id, seq: j + 1, name, spec, qty: "1", unit: "式", listPrice: round(e.amountList * r), netPrice: round(e.amountNet * r), costPrice: round(e.amountCost * r) }));
  }));

  /* 受注台帳 (design system の SITES 7件 + 完成済1件) */
  const OS = [
    { code: "K-2026-0418", deal: 0, pm: "中村", start: -160, end: 112, prog: 62 },
    { code: "K-2026-0402", deal: 1, pm: "中村", start: -230, end: 41, prog: 81 },
    { code: "K-2026-0377", deal: 2, pm: "伊藤", start: -120, end: 156, prog: 48 },
    { code: "K-2026-0351", deal: 3, pm: "渡辺", start: -260, end: 15, prog: 93 },
    { code: "K-2026-0329", deal: 4, pm: "伊藤", start: -150, end: 141, prog: 39 },
    { code: "K-2026-0305", deal: 5, pm: "渡辺", start: -140, end: 80, prog: 51 },
    { code: "K-2025-1188", deal: 6, pm: "中村", start: -380, end: 8, prog: 97 },
  ];
  const ordRows = await db.insert(s.orders).values(OS.map((o) => {
    const dl = dealRows[o.deal];
    return {
      code: o.code, name: dl.name, dealId: dl.id, customerId: dl.customerId, buildingId: dl.buildingId, salesId: dl.staffId, managerId: E[o.pm], departmentId: dept["500"],
      kind: dl.kind === "新規" ? "新築" : "改修", contractAmount: dl.amountNet, orderBudget: round(dl.amountNet * 0.78),
      startDate: d(TODAY.add(o.start, "day").toString()), endDate: d(TODAY.add(o.end, "day").toString()), contractDate: d(TODAY.add(o.start - 14, "day").toString()),
      progress: o.prog, completion: "未成", status: "承認済", recognition: dl.amountNet >= 50_000_000 ? "工事進行基準" : "工事完成基準",
      site: bld.find((b) => b.id === dl.buildingId)!.address,
    };
  })).returning();

  /* 実行予算 + 明細 */
  const BUD_RATE = [0.771, 0.787, 0.753, 0.779, 0.784, 0.776, 0.794];
  const budgetIds: number[] = [];
  for (const [i, o] of ordRows.entries()) {
    const total = round(o.contractAmount * BUD_RATE[i]);
    const versions = i === 0 ? 2 : 1;
    for (let v = 1; v <= versions; v++) {
      const t = v === versions ? total : round(total - 3_850_000);
      const pending = i === 0 && v === 2;
      const [b] = await db.insert(s.budgets).values({
        orderId: o.id, version: v, status: pending ? "承認待ち" : "承認済", total: t, createdBy: o.managerId, reason: v === 1 ? "初版" : "追加制御盤の発生による増額",
        approvedAt: pending ? null : new Date(),
      }).returning();
      if (!pending) budgetIds[i] = b.id;
      const lines = [
        ["中央監視設備", "機器費(アズビル)", "中央監視装置・DDC一式", azbil.id, 0.36],
        ["自動制御設備", "材料費", "センサー・バルブ類", P[4]?.id ?? null, 0.14],
        ["計装配線工事", "外注費", "配線・配管工事一式", P[0].id, 0.27],
        ["試運転調整", "労務費", "自社調整員", null, 0.13],
        ["共通仮設", "経費", "現場経費・宿泊費", null, 0.1],
      ] as const;
      await db.insert(s.budgetItems).values(lines.map(([workType, costItem, description, vendorId, r], j) => ({
        budgetId: b.id, seq: j + 1, workType, costItem, description, vendorId, qty: "1", unit: "式", unitPrice: round(t * r), amount: round(t * r),
      })));
    }
  }

  /* 発注 + 検収 */
  const COST_RATE = [0.68, 0.937, 0.556, 0.902, 0.472, 0.507, 0.965];
  let poSeq = 1, insSeq = 1;
  for (const [i, o] of ordRows.entries()) {
    const total = round(o.contractAmount * BUD_RATE[i]);
    const plan = [
      ["アズビル発注", "機器費(アズビル)", "中央監視装置・DDC一式", azbil, 0.36],
      ["機器発注", "材料費", "センサー・電動弁類", P.find((p) => p.name.startsWith("丸栄"))!, 0.14],
      ["工事発注", "外注費", "計装配線工事一式", P[0], 0.27],
    ] as const;
    for (const [k, [kind, costItem, title, v, r]] of plan.entries()) {
      const amount = round(total * r);
      const pending = (i === 1 && k === 2) || (i === 2 && k === 0);
      const [po] = await db.insert(s.purchaseOrders).values({
        code: `PO-${TODAY.subtract(2, "month").format("YYMM")}-${String(poSeq++).padStart(4, "0")}`, orderId: o.id, vendorId: v.id, kind, costItem, title: `${title}`,
        issueDate: d(dayjs(o.startDate!).add(20 + k * 10, "day").toString()), deliveryDate: d(dayjs(o.startDate!).add(60 + k * 10, "day").toString()), amount,
        status: pending ? "承認待ち" : "承認済", sendStatus: pending ? "未送信" : v.btob || kind === "アズビル発注" ? (i === 4 && k === 1 ? "エラー" : "送信済") : "対象外",
        createdBy: o.managerId, specialNote: kind === "工事発注" ? "安全書類は着工 7日前までに提出のこと。" : null,
      }).returning();
      await db.insert(s.purchaseOrderItems).values([{ poId: po.id, seq: 1, name: title, qty: "1", unit: "式", unitPrice: amount, amount }]);
      if (!pending) {
        const rate = Math.min(100, Math.round(COST_RATE[i] * 100 + (k === 0 ? 10 : -5)));
        const months = rate >= 90 ? 2 : 1;
        for (let m = 0; m < months; m++) {
          const part = months === 2 ? (m === 0 ? 0.6 : 0.4) : 1;
          const r2 = Math.min(1, rate / 100);
          const dt = TODAY.subtract(months - m, "month").endOf("month");
          await db.insert(s.inspections).values({
            code: `IN-${dt.format("YYMM")}-${String(insSeq++).padStart(4, "0")}`, poId: po.id, inspectMonth: dt.format("YYYY-MM"), inspectDate: d(dt.toString()),
            rate: Math.round(rate * (m === 0 && months === 2 ? 0.6 : 1)), amount: round(amount * r2 * part), status: "検収済", source: v.btob ? "BtoB取込" : "手入力", createdBy: E["小林"],
          });
        }
      }
    }
  }

  /* 出面 (直近 3週間) */
  const techs = [E["中村"], E["伊藤"], E["渡辺"]];
  const att: (typeof s.attendances.$inferInsert)[] = [];
  for (let day = 21; day >= 1; day--) {
    const dt = TODAY.subtract(day, "day");
    if (dt.day() === 0 || dt.day() === 6) continue;
    for (const [k, t] of techs.entries()) {
      const o = ordRows[(k * 2 + (day % 2)) % ordRows.length];
      att.push({ employeeId: t, orderId: o.id, workDate: d(dt.toString()), hours: String(pick([7.5, 8, 8, 6])), overtime: String(pick([0, 0, 1, 2])), status: day > 7 ? "承認済" : "下書き" });
    }
  }
  await db.insert(s.attendances).values(att);

  /* 請求・入金 */
  let invSeq = 1;
  const invRows: (typeof s.invoices.$inferSelect)[] = [];
  for (const [i, o] of ordRows.entries()) {
    const parts = o.progress >= 90 ? [0.4, 0.5] : o.progress >= 50 ? [0.4] : [0.3];
    for (const [k, r] of parts.entries()) {
      const issue = TODAY.subtract((parts.length - k) * 35, "day");
      const amount = round(o.contractAmount * r);
      const paid = k < parts.length - 1 || i % 3 === 0;
      const [inv] = await db.insert(s.invoices).values({
        code: `INV-${issue.format("YYMM")}-${String(invSeq++).padStart(4, "0")}`, orderId: o.id, customerId: o.customerId, title: `${o.name} 出来高請求 第${k + 1}回`,
        issueDate: d(issue.toString()), dueDate: d(issue.add(1, "month").endOf("month").toString()), amount, tax: Math.floor(amount * 0.1),
        received: paid ? Math.floor(amount * 1.1) : 0, status: paid ? "入金済" : "発行済",
      }).returning();
      invRows.push(inv);
      if (paid) await db.insert(s.receipts).values({ receivedDate: inv.dueDate, payerName: C.find((c) => c.id === o.customerId)!.name, amount: inv.received, method: "振込", source: "FBANK", invoiceId: inv.id, matchedAt: new Date() });
    }
  }
  // 未消込の FBANK 入金 (消込デモ用)
  const unpaid = invRows.filter((v) => v.status === "発行済");
  await db.insert(s.receipts).values([
    ...unpaid.slice(0, 2).map((inv) => ({ receivedDate: d(TODAY.subtract(2, "day").toString()), payerName: C.find((c) => c.id === inv.customerId)!.name.replace("(株)", "ｶ)"), amount: Math.floor(inv.amount * 1.1), method: "振込", source: "FBANK" })),
    { receivedDate: d(TODAY.subtract(1, "day").toString()), payerName: "ﾄｳﾎｳｶｶﾞｸｺｳｷﾞﾖｳ", amount: 5_500_000, method: "振込", source: "FBANK" },
  ]);
  // 未請求 (竣工済・計上前)
  await db.insert(s.invoices).values({ code: `INV-${TODAY.format("YYMM")}-${String(invSeq++).padStart(4, "0")}`, orderId: ordRows[6].id, customerId: ordRows[6].customerId, title: `${ordRows[6].name} 竣工請求`, issueDate: d(TODAY.toString()), dueDate: d(TODAY.add(1, "month").endOf("month").toString()), amount: round(ordRows[6].contractAmount * 0.1), tax: Math.floor(round(ordRows[6].contractAmount * 0.1) * 0.1), status: "未発行" });

  /* 経費 */
  const EX = [
    ["旅費交通費", "鈴木", "大阪出張 (新幹線・宿泊)", 48_620, "承認待ち", null],
    ["仮払申請", "渡辺", "現場宿泊費 仮払", 150_000, "承認待ち", 1],
    ["交際費", "山田", "三和不動産様 会食", 32_400, "承認済", 0],
    ["旅費交通費", "佐藤", "横浜現場 交通費 11月分", 12_860, "差戻し", 2],
    ["経費精算", "伊藤", "現場消耗品 (養生テープ等)", 8_740, "下書き", 4],
    ["支払依頼", "小林", "産廃処理費 支払依頼", 220_000, "承認済", 3],
  ] as const;
  const exRows = await db.insert(s.expenses).values(EX.map(([kind, who, title, amount, status, oi], i) => ({
    code: `EX-${TODAY.format("YYMM")}-${String(i + 1).padStart(4, "0")}`, kind, employeeId: E[who], orderId: oi == null ? null : ordRows[oi].id, title, amount, status,
    applyDate: d(TODAY.subtract(ri(1, 9), "day").toString()), note: status === "差戻し" ? "領収書の添付不足" : null,
  }))).returning();
  await db.insert(s.expenseItems).values(exRows.map((e) => ({
    expenseId: e.id, useDate: e.applyDate, account: e.kind === "交際費" ? "交際費" : e.kind === "経費精算" ? "消耗品費" : "旅費交通費", description: e.title, amount: e.amount,
  })));

  /* 在庫 */
  const items = await db.insert(s.inventoryItems).values([
    ["P-10021", "温度センサー TY7043", "アズビル", "アズビル", "個", "本社倉庫", 42, 9_800, 20],
    ["P-10035", "電動二方弁 VY5104", "アズビル", "アズビル", "個", "本社倉庫", 6, 58_400, 10],
    ["P-10102", "DDCコントローラ WY5111", "アズビル", "アズビル", "台", "本社倉庫", 4, 186_000, 2],
    ["P-30002", "制御ケーブル CVVS 1.25sq", "日東ケーブル", "一般", "m", "福岡倉庫", 1_250, 180, 500],
    ["P-30011", "LANケーブル Cat6A", "日東ケーブル", "一般", "m", "本社倉庫", 820, 240, 300],
    ["P-40001", "UPS 1kVA", "丸栄電機", "一般", "台", "現場仮置き", 3, 68_000, 2],
    ["P-40020", "リモートユニット RU-200", "アズビル", "アズビル", "台", "本社倉庫", 1, 124_000, 2],
  ].map(([code, name, maker, category, unit, location, qty, unitPrice, minQty]) => ({ code, name, maker, category, unit, location, qty, unitPrice, minQty } as typeof s.inventoryItems.$inferInsert))).returning();
  await db.insert(s.inventoryMoves).values(items.flatMap((it, i) => [
    { itemId: it.id, kind: "入庫", qty: it.qty + 10, moveDate: d(TODAY.subtract(40, "day").toString()), note: "定期購入", createdBy: E["小林"] },
    { itemId: it.id, kind: "出庫", qty: 10, orderId: ordRows[i % ordRows.length].id, moveDate: d(TODAY.subtract(12, "day").toString()), note: "現場払出 (原価振替)", createdBy: E["伊藤"] },
  ]));

  /* 会議 */
  const KINDS = ["着工会議", "技術検討・予算会議", "進捗会議", "完了・報告会議"];
  await db.insert(s.meetings).values(ordRows.flatMap((o) => KINDS.map((kind, k) => {
    const plan = dayjs(o.startDate!).add(k * 60, "day");
    const done = o.progress >= [0, 20, 50, 95][k] && plan.isBefore(TODAY);
    return { orderId: o.id, kind, planDate: d(plan.toString()), heldDate: done ? d(plan.toString()) : null, status: done ? "完了" : "予定", attendees: done ? "営業・設計・工事・協力会社" : null, minutes: done ? `${kind}を実施。工程・安全・品質について確認した。` : null };
  })));

  /* 承認依頼 (承認待ち) */
  let apSeq = 1;
  const pend = async (type: TargetType, targetId: number, title: string, summary: string, amount: number, applicant: number, orderId: number | null, payload?: Record<string, unknown>) => {
    const [r] = await db.insert(s.approvalRequests).values({ code: `AP-${TODAY.format("YYMM")}-${String(apSeq++).padStart(4, "0")}`, targetType: type, targetId, title, summary, amount, applicantId: applicant, orderId, payload: payload ?? null, createdAt: TODAY.subtract(ri(0, 4), "day").toDate() }).returning();
    await db.insert(s.approvalSteps).values(routeFor(type, amount).map((st, i) => ({ requestId: r.id, seq: i + 1, label: st.label, approverRoles: st.roles.join(","), status: i === 0 ? "承認待ち" : "未着手" })));
  };
  const b2 = await db.query.budgets.findFirst({ where: (b, { eq, and }) => and(eq(b.orderId, ordRows[0].id), eq(b.version, 2)) });
  await pend("budget", b2!.id, `${ordRows[0].name} 実行予算 第2版`, `実行予算 ${b2!.total.toLocaleString()}円 (前回比 +3,850,000円)`, b2!.total, E["中村"], ordRows[0].id);
  const pendingPos = await db.query.purchaseOrders.findMany({ where: (p, { eq }) => eq(p.status, "承認待ち") });
  for (const po of pendingPos) await pend("po", po.id, `${po.kind} ${po.title}`, `${vend.find((v) => v.id === po.vendorId)!.name} ${po.amount.toLocaleString()}円`, po.amount, E["中村"], po.orderId);
  for (const ex of exRows.filter((e) => e.status === "承認待ち")) await pend("expense", ex.id, `${ex.kind} ${ex.title}`, `${ex.amount.toLocaleString()}円`, ex.amount, ex.employeeId, ex.orderId);
  // 差戻し済み履歴 (自分の申請一覧用)
  const [rj] = await db.insert(s.approvalRequests).values({ code: `AP-${TODAY.format("YYMM")}-${String(apSeq++).padStart(4, "0")}`, targetType: "expense", targetId: exRows[3].id, title: `旅費交通費 ${exRows[3].title}`, summary: `${exRows[3].amount.toLocaleString()}円`, amount: exRows[3].amount, applicantId: exRows[3].employeeId, status: "差戻し", closedAt: new Date() }).returning();
  await db.insert(s.approvalSteps).values({ requestId: rj.id, seq: 1, label: "所属長", approverRoles: "sales_mgr,tech_mgr,ga_mgr", status: "差戻し", actedBy: E["山田"], comment: "領収書の添付不足", actedAt: new Date() });

  /* 掲示板 */
  await db.insert(s.bulletins).values([
    { title: "【重要】今月度 月締め日の変更について (26日 → 24日)", important: true, postedBy: "総務部", authorId: E["田中"], body: "年末のため月締め日を前倒しします。検収・経費の入力をお早めにお願いします。" },
    { title: "システムメンテナンスのお知らせ: 日曜 1:00〜5:00", postedBy: "情報システム", authorId: E["システム"], body: "FileMaker Server → 新基盤移行のリハーサルを実施します。" },
    { title: "年末年始休業期間中の現場対応体制について", postedBy: "技術管理部", authorId: E["高橋"] },
    { title: "安全衛生大会 開催案内 (本社大会議室)", postedBy: "品質安全", authorId: E["高橋"] },
  ]);

  /* 連携ログ */
  const SYS: [string, string, string, string, number, string?][] = [
    ["Galileopt", "送信", "仕訳CSV (日次)", "正常", 128], ["Galileopt", "受信", "従業員・科目マスタCSV", "正常", 36],
    ["BtoBプラットフォーム", "送信", "発注API", "正常", 12], ["BtoBプラットフォーム", "受信", "検収(出来高)API", "正常", 9],
    ["アズビル WebEDI", "送信", "アズビル発注", "正常", 4], ["X'sion", "受信", "勤怠CSV (日次)", "エラー", 0, "ファイル形式エラー: 3行目 社員コード不正"],
    ["FBANK", "受信", "入金明細取込", "正常", 3], ["FBANK", "送信", "総合振込 (全銀)", "正常", 18], ["OneGate", "受信", "SSO 認証", "正常", 214], ["LINE WORKS", "送信", "承認依頼通知", "正常", 8],
  ];
  await db.insert(s.integrationLogs).values(SYS.map(([system, direction, kind, status, count, message]) => ({ system, direction, kind, status, count, message: message ?? null, createdAt: TODAY.subtract(ri(1, 12), "hour").toDate() })));

  console.log("Seed completed.");
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
