# Chiyoda Keiso — Hệ thống core (Prototype)

Prototype chạy được cho hệ thống quản lý toàn bộ vòng đời công trình (thương lượng → báo giá → nhận đơn → ngân sách thực thi → đặt hàng → chấm công → nghiệm thu → xuất hoá đơn → thu/chi), dựa trên `overview_system.md`, bộ tài liệu bàn giao sau NDA (basic design: danh sách bảng, phân quyền, danh sách màn hình) và design system `koji/index.html`.

| Lớp | Công nghệ |
|---|---|
| Frontend | Next.js 16 (App Router) · React 19 · Ant Design 6 · Tailwind CSS 4 |
| Backend | Next.js Route Handlers (`src/app/api/**`) · Zod validate · JWT cookie (jose) |
| DB | PostgreSQL · Drizzle ORM (`src/db/schema.ts`) |

## Chạy local

```bash
cp .env.example .env
# 1) Khởi động PostgreSQL — chọn 1 trong 2:
docker compose up -d          # nếu có Docker
npm run db:local              # không có Docker: Postgres nhúng (embedded-postgres), giữ terminal này mở
# 2) Tạo bảng + dữ liệu mẫu
npm install
npm run db:reset              # drizzle-kit push + seed (chạy lại bất cứ lúc nào để reset dữ liệu)
# 3) Chạy app
npm run dev                   # http://localhost:3000
```

Tài khoản demo (mật khẩu đều là `password`) — chọn nhanh ở màn hình đăng nhập:

| ID | Người dùng | Vai trò | Dùng để thử |
|---|---|---|---|
| CK10234 | Yamada Taro | Trưởng phòng Kinh doanh | Dashboard Kinh doanh, duyệt báo giá / đơn nhận |
| CK10301 | Sato Misaki | Nhân viên Kinh doanh | Tạo thương lượng, báo giá, đơn nhận |
| CK20208 | Nakamura Ken | Nhân viên Kỹ thuật | Ngân sách thực thi, đặt hàng, chấm công |
| CK20115 | Takahashi Osamu | Trưởng phòng Kỹ thuật | Duyệt ngân sách, đặt hàng, chấm công |
| CK30102 | Tanaka Megumi | Trưởng phòng Tổng vụ | Đăng ký chính thức tín dụng, chốt thanh toán, master |
| CK30211 | Kobayashi Makoto | Nhân viên Tổng vụ | Nghiệm thu, hoá đơn, đối chiếu thu tiền, dữ liệu thanh toán |
| CK90001 | Chiyoda Ichiro | Ban lãnh đạo | Dashboard lợi nhuận đơn hàng |
| CK00001 | Quản trị hệ thống | admin | Toàn quyền |

## Giao diện & đa ngôn ngữ (Nhật / Việt)

- Sidebar + header port 1:1 từ design `index.html` (`src/app/shell.css`, `src/components/AppShell.tsx`): logo SVG, menu nhóm có sub-menu, pill số lượng, nút `+` tạo nhanh, thu gọn (84px, nhớ trạng thái), drawer trên mobile, menu chọn ngôn ngữ.
- Nút chính (primary) / Segmented / Tabs / Pagination dùng gradient `#1F5193 → #017B92` giống bản HTML (`globals.css`).
- Font Noto Sans JP, cỡ chữ 14–38px (Tailwind `text-xs/sm` = 14px, antd `fontSize` 15 / `fontSizeSM` 14).
- Ngôn ngữ lưu ở cookie `koji_lang`. Shell dịch bằng `t()` (render đúng ngay từ server); nội dung trang dịch bằng engine `tr()` port từ bản HTML (`src/i18n/translate.ts`) + `MutationObserver`. Từ điển: `vi.base.json` (lấy từ bản HTML) + `vi.app.json` (thuật ngữ của app). Giá trị trong form / DB luôn giữ tiếng Nhật.
- Thêm chuỗi mới: viết bằng tiếng Nhật trong code, rồi thêm bản dịch vào `src/i18n/vi.app.json`.

## Phạm vi đã implement

**Luồng 11 bước end-to-end có lưu DB thật**, gồm các màn hình (mã SC theo basic design):

| Nhóm | Màn hình | Chức năng chính |
|---|---|---|
| Dùng chung | Đăng nhập (SC01), Business Flow | ID / mật khẩu, khoá sau 5 lần sai, đổi mật khẩu; OneGate SSO là nút mock |
| Dashboard | Kinh doanh / Kỹ thuật (SC02/03), Tổng vụ / Nghiệp vụ (SC04/05), Lợi nhuận đơn nhận (SC06) | Công trình đang chạy, cảnh báo tự tính (vượt ngân sách, trễ tiến độ, chưa xuất hoá đơn, chưa nghiệm thu, nhắc ghi nhận, ngân sách chưa duyệt), yêu cầu duyệt, bảng tin, trạng thái liên kết ngoài, biểu đồ doanh thu tháng |
| Phê duyệt | Phê duyệt (SC105) | Workflow chung nhiều bước theo phòng ban × số tiền, duyệt / trả lại (bắt buộc lý do), không tự duyệt đơn của mình, lịch sử phê duyệt |
| Kinh doanh | Sổ toà nhà (SC07/08), Thương lượng (SC09/10), Sổ báo giá (SC11/12), Yêu cầu thiết kế | Tự đánh số, mỗi thương lượng chỉ 1 báo giá hiệu lực → khi duyệt tự phản ánh giá sang thương lượng, cảnh báo toà nhà trên 10 năm |
| Thi công | Nhận đơn · Sổ công trình (SC13/14), Ngân sách thực thi (SC15, có quản lý phiên bản + so sánh bản trước), Chi phí thực tế, Hoá đơn · Thu tiền (tab), Biên bản họp (SC29/30) | Chi phí thực tế = nghiệm thu + chấm công × đơn giá + xuất kho + chi phí |
| Mua hàng | Tra cứu đơn đặt hàng (SC33), Nhập đơn đặt hàng — công trình / thiết bị / Azbil (SC16–18), Chốt đơn đặt hàng · Gửi BtoB / WebEDI (SC35) | Kiểm tra vượt ngân sách thực thi theo khoản mục, chặn đặt hàng với NCC chưa đăng ký chính thức |
| Nghiệm thu | Nhập nghiệm thu (SC38) | Nhập % tiến độ luỹ kế, tự tính số tiền lần này, huỷ trước khi tạo thanh toán |
| Chấm công | Nhập chấm công (SC68) | Lưới tuần × công trình, giờ thường / tăng ca, chặn > 24h / ngày, xin duyệt theo tuần |
| Kế toán | Hoá đơn · Đối chiếu thu tiền (SC99), Tạo dữ liệu thanh toán (SC42) | Import CSV FBANK, gợi ý đối chiếu theo số tiền, tạo thanh toán theo NCC → chốt → xuất file **định dạng Zengin** (120 ký tự / bản ghi) |
| Chi phí | Chi phí · Đơn đề nghị (SC55): công tác phí, tiếp khách, quyết toán, tạm ứng, đề nghị chi | Phân biệt chi phí hiện trường và chi phí quản lý |
| Master | Đối tác · Tín dụng (SC106/107), Kho (SC74), Master (SC118), Nhân viên | Đăng ký tạm → đang xét duyệt → đăng ký chính thức (chỉ Trưởng phòng Tổng vụ), nhập / xuất / kiểm kê kho |
| Dùng chung | Lịch sử thay đổi (t_History), Bình luận (t_Comment), Log liên kết ngoài | Mọi thay đổi đều ghi diff dạng JSON |

**Phân quyền**: 27 chức vụ trong sheet phân quyền được gom thành 10 nhóm (`src/lib/permissions.ts`); kiểm tra ở cả menu, page (`requireAccess`) và API (`route(..., { roles })`).

## Những phần là mock / chưa làm

- Liên kết ngoài (Galileopt, BtoB Platform, WebEDI, X'sion, FBANK, LINE WORKS, OneGate): chỉ **mô phỏng** và ghi `integration_logs` — chờ API spec từ khách.
- File Zengin xuất UTF-8 (production cần Shift_JIS); Densai và Biz STATION chưa làm.
- Chưa có: báo biểu PDF (~30 report — danh sách báo biểu còn trống), AI-OCR, màn iPhone (gói Matsu), sổ sách theo luật Điều 40, chốt chấm công theo tháng, archive.
- Route phê duyệt đang hard-code trong `src/lib/approval-routes.ts` (thiết kế gốc là master t_ApprovalRoute + import Excel).

## Xuất bản HTML tĩnh cho khách review

```bash
npm run build && npx next start -p 3200      # terminal 1 (DB đang chạy, đã seed)
npx tsx scripts/export-static.ts ../koji-static-review   # terminal 2
```

Script dùng Chrome chụp DOM đã render của toàn bộ màn hình (Nhật + Việt, từng tab, mọi bản ghi mẫu), gom CSS vào `assets/`, đổi link sang `.html` tương đối. Mở `koji-static-review/index.html` trực tiếp bằng trình duyệt, không cần server / DB. Cần Chrome tại `/Applications/Google Chrome.app` (hoặc đặt biến `CHROME_PATH`).

## Cấu trúc

```
src/
  db/schema.ts            # 30 bảng (map từ danh sách bảng t_xxx trong DB概要)
  db/seed.ts              # dữ liệu mẫu (giả lập)
  lib/server/             # session, wrapper API, engine phê duyệt, queries (tổng hợp chi phí / cảnh báo), audit
  app/api/**              # REST API (CRUD chung + nghiệp vụ: submit, approvals, budgets, purchase-orders, payments…)
  app/(main)/**           # các màn hình (server component lấy dữ liệu + client component antd)
  components/             # AppShell, FormModal, LineItems, CrudTable, domain/*
```
