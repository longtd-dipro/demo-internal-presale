# 千代田計装 基幹システム — Prototype (Koji)

Prototype chạy được cho hệ thống quản lý toàn bộ vòng đời công trình (商談 → 見積 → 受注 → 実行予算 → 発注 → 出面 → 検収 → 請求 → 入金・支払),
dựa trên `overview_system.md`, bộ tài liệu `★NDA後お渡し資料セット` (基本設計書: テーブル一覧・権限・画面一覧) và design system `koji/index.html`.

| Layer | Công nghệ |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · Ant Design 6 · Tailwind CSS 4 |
| Backend | Next.js Route Handlers (`src/app/api/**`) · Zod validate · JWT cookie (jose) |
| DB | PostgreSQL · Drizzle ORM (`src/db/schema.ts`) |

## Chạy local

```bash
cp .env.example .env
# 1) Khởi động PostgreSQL — chọn 1 trong 2:
docker compose up -d          # có Docker
npm run db:local              # không có Docker: Postgres nhúng (embedded-postgres), giữ terminal này mở
# 2) Tạo bảng + dữ liệu mẫu
npm install
npm run db:reset              # drizzle-kit push + seed (chạy lại bất cứ lúc nào để reset dữ liệu)
# 3) Chạy app
npm run dev                   # http://localhost:3000
```

Tài khoản demo (mật khẩu đều là `password`) — chọn nhanh ở màn hình login:

| ID | Người dùng | Role | Dùng để thử |
|---|---|---|---|
| CK10234 | 山田 太郎 | 営業部 課長 | Dashboard営業, phê duyệt 見積/受注 |
| CK10301 | 佐藤 美咲 | 営業部 課員 | Tạo 商談・見積・受注 |
| CK20208 | 中村 健 | 技術部 課員 | 実行予算, 発注, 出面 |
| CK20115 | 高橋 修 | 技術部 課長 | Phê duyệt 予算/発注/出面 |
| CK30102 | 田中 恵 | 総務部 課長 | 与信本登録, 支払確定, マスタ |
| CK30211 | 小林 誠 | 総務部 業務課 | 検収, 請求, 入金消込, 支払データ |
| CK90001 | 千代田 一郎 | 役員 | 受注利益ダッシュボード |
| CK00001 | システム管理者 | admin | Toàn quyền |

## UI & đa ngôn ngữ (JA / VI)

- Sidebar + header port 1:1 từ design `index.html` (`src/app/shell.css`, `src/components/AppShell.tsx`): logo SVG, menu nhóm có sub-menu, pill số lượng, nút `+` tạo nhanh, thu gọn (84px, nhớ trạng thái), drawer trên mobile, menu chọn ngôn ngữ.
- Primary button / Segmented / Tabs / Pagination dùng gradient `#1F5193 → #017B92` như bản HTML (`globals.css`).
- Font Noto Sans JP, cỡ chữ 14–38px (Tailwind `text-xs/sm` = 14px, antd `fontSize` 15 / `fontSizeSM` 14).
- Ngôn ngữ lưu ở cookie `koji_lang`. Shell dịch bằng `t()` (render đúng ngay từ server); nội dung trang dịch bằng engine `tr()` port từ bản HTML (`src/i18n/translate.ts`) + `MutationObserver`. Từ điển: `vi.base.json` (lấy từ bản HTML) + `vi.app.json` (thuật ngữ của app). Giá trị trong form/DB luôn giữ tiếng Nhật.
- Thêm chuỗi mới: viết bằng tiếng Nhật trong code, rồi thêm bản dịch vào `src/i18n/vi.app.json`.

## Phạm vi đã implement

**Luồng 11 bước end-to-end có lưu DB thật**, gồm các màn hình (mã SC theo 基本設計書):

| Nhóm | Màn hình | Chức năng chính |
|---|---|---|
| 共通 | ログイン (SC01), 業務フロー | ID/PW, khoá sau 5 lần sai, đổi mật khẩu; OneGate SSO là nút mock |
| Dashboard | 営業・技術 (SC02/03), 総務・業務 (SC04/05), 受注利益 (SC06) | Công trình đang chạy, アラーム tự tính (予算超過・工期遅延・未請求・未検収・計上催促・予算未承認), 承認依頼, 掲示板, trạng thái liên kết ngoài, biểu đồ doanh thu tháng |
| 承認 | 承認 (SC105) | Workflow chung nhiều bước theo 部門×金額, approve/差戻し (bắt buộc lý do), không tự duyệt đơn của mình, lịch sử phê duyệt |
| 営業 | 建物台帳 (SC07/08), 商談 (SC09/10), 見積台帳 (SC11/12), 設計依頼 | Tự đánh số, 有効見積 duy nhất/商談 → khi duyệt tự phản ánh giá vào 商談, cảnh báo toà nhà >10 năm |
| 工事 | 受注・工事台帳 (SC13/14), 実行予算 (SC15, có 版管理 + so sánh bản trước), 原価実績, 請求・入金 tab, 会議記録 (SC29/30) | 原価実績 = 検収 + 出面×単価 + 在庫払出 + 経費 |
| 購買 | 発注照会 (SC33), 発注入力 工事/機器/アズビル (SC16–18), 発注確定・BtoB/WebEDI 送信 (SC35) | Kiểm tra vượt 実行予算 theo 費目, chặn đặt hàng NCC chưa 本登録 |
| 検収 | 検収入力 (SC38) | Nhập 出来高 luỹ kế %, tự tính số tiền lần này, huỷ trước khi tạo thanh toán |
| 出面 | 出面入力 (SC68) | Lưới tuần × công trình, giờ thường/tăng ca, chặn >24h/ngày, xin duyệt theo tuần |
| 経理 | 請求・入金消込 (SC99), 支払データ作成 (SC42) | FBANK CSV import, gợi ý 消込 theo số tiền, tạo 支払 theo NCC → 確定 → xuất file **全銀フォーマット** (120 ký tự/record) |
| 経費 | 経費・申請書 (SC55): 旅費交通費/交際費/経費精算/仮払/支払依頼 | Phân biệt 現場経費 vs 販管費 |
| マスタ | 取引先・与信 (SC106/107), 在庫 (SC74), マスタ (SC118), 従業員 | 仮登録→審査中→本登録 (chỉ 総務課長), nhập/xuất/棚卸 kho |
| 共通 | 変更履歴 (t_History), コメント (t_Comment), 外部連携ログ | Mọi thay đổi đều ghi diff JSON |

**Phân quyền**: 27 chức vụ trong sheet 権限 được gom thành 10 nhóm (`src/lib/permissions.ts`); kiểm tra ở cả menu, page (`requireAccess`) và API (`route(..., { roles })`).

## Bổ sung theo danh sách ETA (xem `../ETA_vs_Prototype.md`)

- **157/157 màn hình** trong menu đều trỏ tới màn hình thật; nhóm **追加機能 (ETA)** chứa các chức năng ETA ngoài 157 màn hình.
- **Chứng từ chung** `/docs/[kind]` (`src/lib/doc-kinds.ts`): 注文書, 見積依頼書, 追加工事見積, 法40条帳簿 (tự điền từ 受注), 品質・工程/安全, 支払伝票, 支払変更, 相殺, 振替伝票, 在庫出荷依頼 (出庫実行 → trừ kho + 原価振替), 機器出荷依頼, 入庫リスト, 出面(協力会社), SOL会議, 新規取引申請, 支払条件変更, パスワード再発行. Loại cần duyệt đi qua workflow chung.
- **Batch** `/batch/[key]` (条件→確認→実行→結果) và **Report/Checklist** `/reports/[key]` (`src/lib/batches.ts`).
- Popup/thao tác: 取り下げ/取り戻し, bảng so sánh khi duyệt, テンプレート/購入品リスト khi đặt hàng, 検収 theo 出来高率/数量/査定額, 入金入力 tay, スポット支払先, đính kèm + プレビュー, 仮払消込, CSV/Excel取込 (出面・実行予算), 与信審査 workflow, tự điền ngân hàng, 社員 (ロック解除/停止/削除/PW初期化), 設計依頼, 実行予算履歴 + so sánh, 原価予測, 棚卸 (chốt/khoá), master 20 loại.

## Bổ sung theo luồng nghiệp vụ demo UnderMt (Brushup_2)

> DB đã có dữ liệu từ trước: chạy `npm run db:push` rồi `npm run db:migrate-flows` (một lần) để thêm cột/bảng mới và chuyển dữ liệu cũ. DB mới tạo thì dùng `npm run db:reset` như bình thường.

| Luồng | Bổ sung |
|---|---|
| 請求依頼 → 受付 → 発行 | 営業/技術 gửi **請求依頼** (区分 出来高/完工, NAS Path, nội dung) → 業務 **受付** hoặc **差戻し** (bắt buộc lý do) → 業務 **発行**. Người yêu cầu sửa và **再依頼**. Tab 請求 hiển thị 契約額 / 累計 / 請求残 |
| 売上月締 (`/closing`) | 竣工確認 (ghi ngày 竣工) → 業務 chốt tháng các 請求 đã phát hành → xác nhận kết quả liên kết Galileopt. Cảnh báo 未発行 / 竣工済未請求 / 未検収 trước khi chốt. Tháng đã chốt thì không tạo/phát hành 請求 vào tháng đó; 総務課長 huỷ được nếu chưa xác nhận liên kết |
| 入金配賦 → 消込確定 | Một khoản 入金 chia cho nhiều 請求 (`receipt_allocations`), lưu 配賦 trước rồi mới **確定** (cập nhật 入金済) |
| 取引先 与信 | Trường 営業種別 / NDA確認 / 反社チェック / 与信・反社確認結果; NDA và 反社 phải 確認済 mới nộp 与信審査 |
| 設計依頼 | 依頼 → **受付・担当割当** → 対応 → **結果返却** (bắt buộc kết quả, NAS Path) → 営業 受領 / 差戻し |
| 受注・注文書 | 登録区分 新規/追加工事 (chọn 元工事), 客先注文番号 / NAS Path; sau duyệt 業務 **注文書照合** (一致 / 差異あり) + 注文請書返送 |
| 発注 | Ghi nhận **送付** (PDF/紙 cho NCC không dùng BtoB) → **注文請書受領**; アズビル: xác định JOB No. + 回答納期 |
| 検収 → 請求書照合 | 業務 nhập 仕入先請求額 → 照合済 / 差異あり; **chỉ 検収 đã 照合済 mới vào 支払データ** |
| 支払 | Sau 全銀 (送信済) → nhập **kết quả ngân hàng → 支払済** |
| 出面 | Batch 出面会計仕訳 đồng thời **締め** (khoá) 出面 đã duyệt của tháng |
| 仮払 | 総務 ghi **支給実績** (振込/現金, ngày) → 精算 → **差額精算** (返金 / 追加支給) |
| 入庫 | Tuỳ chọn **検品** trước khi cộng tồn kho (検品待ち → 良品: cộng số lượng đạt / 要確認: tạm giữ) |
| 在庫出荷依頼 | Bắt buộc **承認** trước khi 出庫実行, thêm bước **受渡確認** |

## Những phần là mock / chưa làm

- Liên kết ngoài (Galileopt, BtoBプラットフォーム, WebEDI, X'sion, FBANK, LINE WORKS, OneGate): chỉ **mô phỏng** và ghi `integration_logs` — chờ API spec từ khách.
- File 全銀 xuất UTF-8 (production cần Shift_JIS); でんさい/Biz STATION chưa làm.
- Chưa có: 帳票 PDF (~30 report — danh sách 帳票一覧 còn trống), AI-OCR, màn iPhone (gói 松), 法40条帳簿, 月締め出面, archive.
- 承認ルート đang hard-code trong `src/lib/approval-routes.ts` (thiết kế gốc là master t_ApprovalRoute + import Excel).

## Xuất bản HTML tĩnh để khách review

```bash
npm run build && npx next start -p 3200      # terminal 1 (DB đang chạy, đã seed)
npx tsx scripts/export-static.ts ../koji-static-review   # terminal 2
```

Script dùng Chrome chụp DOM đã render của toàn bộ màn hình (JA + VI, từng tab, mọi bản ghi mẫu), gom CSS vào `assets/`, đổi link sang `.html` tương đối. Mở `koji-static-review/index.html` trực tiếp bằng trình duyệt, không cần server/DB. Cần Chrome tại `/Applications/Google Chrome.app` (hoặc đặt biến `CHROME_PATH`).

## Cấu trúc

```
src/
  db/schema.ts            # 30 bảng (map từ DB概要 テーブル一覧 t_xxx)
  db/seed.ts              # dữ liệu mẫu (giả lập)
  lib/server/             # session, api wrapper, approval engine, queries (tổng hợp 原価/アラーム), audit
  app/api/**              # REST API (crud chung + nghiệp vụ: submit, approvals, budgets, purchase-orders, payments…)
  app/(main)/**           # các màn hình (server component lấy dữ liệu + client component antd)
  components/             # AppShell, FormModal, LineItems, CrudTable, domain/*
```
