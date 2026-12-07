# Kế hoạch xây dựng TIENTUI (Bản cá nhân tinh gọn & 100% Free)

Tài liệu này tổng hợp toàn bộ định hướng công nghệ, bảo mật, chức năng và lộ trình triển khai cho ứng dụng quản lý chi tiêu cá nhân **TIENTUI** (xây dựng lại từ CashFlow), tối ưu cho nhu cầu sử dụng hàng ngày.

### Nhận diện thương hiệu (Logo & Assets)
- **Tên dự án:** `TIENTUI`
- **Tài nguyên logo (SVG sắc nét, tải 0ms):**
  - `public/favicon.svg` & `public/logo-mark.svg`: Biểu tượng chữ **T** cách điệu kết hợp hình dáng **Lịch tháng** (màu Slate `#0F172A` + Emerald `#10B981`).
  - `public/logo.svg` & `public/logo-dark.svg`: Logo đầy đủ (Biểu tượng + chữ **TIENTUI**) dùng cho Header, Sidebar và màn hình Đăng nhập.

---

## 1. Mục tiêu & Nguyên tắc thiết kế
- **Chi phí 0đ (100% Free):** Deploy online dùng lâu dài không tốn phí hosting hay database.
- **Độ trễ thấp & thao tác mượt mà (Ưu tiên hàng đầu):** Phản hồi tức thì như ứng dụng native/Excel nhờ kiến trúc SPA + Optimistic UI + chọn Server/CDN tối ưu cho Việt Nam.
- **Tinh gọn tối đa:** Loại bỏ hoàn toàn phần AI (AI Advisor, AI Quick Add, Python microservice, API Key) và các luồng đa người dùng rườm rà (đăng ký, email kích hoạt, quên mật khẩu).
- **Ưu tiên tốc độ nhập liệu:** Lấy **Lịch tháng kiểu Excel** làm trải nghiệm trung tâm; phân biệt rõ **4 loại dòng tiền (Thu cá nhân, Chi cá nhân, Góp quỹ, Tiêu quỹ)** bằng cú pháp ngắn gọn và màu sắc riêng biệt.
- **Bảo mật tuyệt đối cho 1 người dùng:** Triển khai công khai trên Internet nhưng chỉ duy nhất 1 tài khoản Gmail cá nhân truy cập được dữ liệu.

---

## 2. Công nghệ, Hạ tầng & Tối ưu độ trễ (100% Free)
| Thành phần | Lựa chọn | Vai trò & Lý do tối ưu độ trễ |
|---|---|---|
| **Frontend** | React + Vite + TypeScript | Kiến trúc SPA nhẹ, tải 1 lần; chuyển tab, bấm ngày, lọc dữ liệu chạy tức thì ở client (0ms network delay). |
| **State & Cache** | **TanStack Query (React Query)** | Cache dữ liệu tháng tại client + **Optimistic UI** (bấm `Enter` nhập giao dịch thấy kết quả ngay 0ms, đồng bộ DB ngầm). |
| **UI & Biểu đồ** | Tailwind CSS + shadcn/ui + Lucide Icons + Recharts | Giao diện tối giản, hiện đại, **ưu tiên tối ưu trọn vẹn cho màn hình Laptop/Desktop trước** (bổ sung giao diện điện thoại ở giai đoạn sau). Áp dụng thêm skill thiết kế `impeccable` & `taste-skill`. |
| **Hosting** | **Cloudflare Pages** *(khuyên dùng)* hoặc **Vercel** (Free) | **Cloudflare Pages** có Edge node tại Việt Nam, băng thông không giới hạn cho static SPA, TTFB cực thấp. |
| **Database & Auth** | **Supabase** — Region **Singapore (`ap-southeast-1`)** (Free Tier) | Chọn server Singapore để độ trễ truy vấn từ Việt Nam chỉ ~30–50ms (thay vì 200ms+ ở US/EU). 500MB PostgreSQL + Google OAuth + RLS. |

---

## 3. Thiết kế Bảo mật (Deploy Internet cho riêng 1 Gmail)
Để đảm bảo không ai có thể dò hoặc đọc/ghi trộm dữ liệu khi web chạy công khai:
1. **Đăng nhập duy nhất bằng Google OAuth:** Không tạo form đăng ký công khai, không lưu mật khẩu.
2. **Khóa cứng Email Whitelist ở tầng Database (Row Level Security - RLS):**
   - Toàn bộ các bảng (`transactions`, `categories`, `daily_notes`, `monthly_settings`) đều bật RLS.
   - Mọi thao tác `SELECT / INSERT / UPDATE / DELETE` đều ép điều kiện:
     ```sql
     auth.uid() = user_id
     AND (auth.jwt() ->> 'email') = 'YOUR_GMAIL@gmail.com'
     ```
   - Kể cả khi người khác biết URL web, đăng nhập bằng một Gmail khác, hoặc gọi trực tiếp API của Supabase bằng `anon key`, **PostgreSQL sẽ từ chối mọi truy vấn**.
3. **Bảo vệ màn hình Frontend:** Nếu tài khoản Google đăng nhập không khớp email cho phép, ứng dụng tự đăng xuất ngay và hiển thị thông báo từ chối truy cập.
4. **Quản lý khóa:** Chỉ dùng `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` ở frontend; không bao giờ đưa `service_role` key vào mã nguồn client.

---

## 4. Đặc tả Chức năng

### 4.1. Lịch tháng kiểu Excel (Tính năng trọng tâm)
- **Hiển thị lịch chính xác & cố định chế độ cả tháng:**
  - Mặc định cố định chỉ hiển thị **lưới lịch cả tháng** (Monthly Grid View), không dùng view tuần/ngày.
  - Tính toán chính xác tuyệt đối **Thứ (T2–CN), Ngày, Tháng, Năm** (bao gồm năm nhuận và số ngày của từng tháng).
  - Thanh điều hướng thời gian: nút `< Tháng trước` / `Tháng sau >`, chọn nhanh **Tháng / Năm**, và nút `Hôm nay`.
- **Cấu trúc hiển thị bên trong mỗi ô ngày (chia vùng & 4 màu phân biệt):**
  - **Phần tiêu đề ô:** Số ngày theo định dạng **`DD/MM/YYYY`** (đánh dấu nổi bật ngày hôm nay) + biểu tượng ghi chú ngày nếu có.
  - **Vùng trên (tiền vào / góp):**
    - **Thu cá nhân (Màu Xanh lá):** Các khoản lương, thưởng, thu nhập (`+...`).
    - **Góp quỹ (Màu Xanh dương):** Các khoản góp vào Quỹ chung.
  - **Vùng dưới (tiền tiêu, tách biệt bằng đường ngăn cách với vùng trên):**
    - **Chi cá nhân (Màu Đỏ):** Các khoản chi tiêu cho bản thân (`-...`).
    - **Tiêu quỹ (Màu Tím):** Các khoản chi tiêu từ Quỹ chung với người yêu.
  - Bấm trực tiếp vào bất kỳ dòng nào để **sửa / xóa nhanh**.
  - **Khoảng trống nhập liệu trực tiếp (Inline Input ở cuối ô ngày):** Luôn sẵn sàng để gõ trực tiếp giao dịch mới ngay trên lịch mà không cần mở popup.
- **Ghi chú ngày (`daily_notes`):**
  - Cho phép ghi chú nhanh theo từng ngày (ví dụ: ngày trả tiền nhà, nhận lương) và ghim lặp lại nếu cần.

### 4.2. Cú pháp nhập nhanh, chuẩn hóa tiền VNĐ, Ngày `DD/MM/YYYY` & Sửa giao dịch (Không AI)
- **Xử lý thuần bằng code/Regex (0ms, không dùng AI API Key):**
  - Cú pháp chuẩn ngay tại khoảng trống trong ô ngày: `"Ghi chú": [ký hiệu] số tiền` (hỗ trợ bỏ dấu ngoặc kép cho nhanh).
  - **Quy tắc phân biệt 4 loại giao dịch:**
    - Bắt đầu bằng **`+`** $\rightarrow$ **Thu cá nhân (`income`) — Màu Xanh lá** *(vd: `Lương tháng 12: +15tr`, `Thưởng: +500k`)*.
    - Bắt đầu bằng **`-`** $\rightarrow$ **Chi cá nhân (`expense`) — Màu Đỏ** *(vd: `Cà phê: -30k`, `Ăn trưa: -45.000`)*.
    - Tiền tố **`q+`** hoặc trong ghi chú có từ khóa **`góp quỹ` / `nạp quỹ`** (không cần dấu) $\rightarrow$ **Góp quỹ (`fund_in`) — Màu Xanh dương** *(vd: `Góp quỹ: 2tr`, `Góp quỹ: q+2tr`)*.
    - **Mặc định không ghi dấu `+` / `-`** (và không phải từ khóa góp quỹ) $\rightarrow$ **Tiêu quỹ (`fund_out`) — Màu Tím** *(vd: `Ăn lẩu: 250k`, `Xem phim: 180.000`)*.
  - Nhấn **`Enter`** hoặc nút xác nhận nhỏ bên cạnh $\rightarrow$ tự động bóc tách thành giao dịch và hiển thị ngay tức thì (Optimistic UI) vào đúng vùng/màu, đồng thời xóa trống ô nhập để gõ tiếp khoản tiếp theo.
- **Nguyên tắc hạch toán Quỹ chung (tránh tính trùng 2 lần):**
  - Khi **Góp quỹ (`fund_in`)**: Tiền cá nhân giảm đi, Số dư Quỹ chung tăng lên.
  - Khi **Tiêu quỹ (`fund_out`)**: Số dư Quỹ chung giảm đi, **không trừ thêm vào chi tiêu cá nhân**.
- **Thống nhất định dạng Ngày & Tiền VNĐ:**
  - **Định dạng ngày:** Luôn hiển thị và nhập/xuất Excel theo chuẩn **`DD/MM/YYYY`** (vd: `07/12/2026`). DB lưu `DATE` chuẩn `YYYY-MM-DD` để sort/index nhanh.
  - **Không lưu/hiển thị Giờ – Phút – Giây:** Chỉ lưu và hiển thị ở cấp Ngày, không hiện giờ/phút/giây nhập để giao diện sạch và gọn mắt.
  - **Thống nhất hiển thị tiền VNĐ (chuẩn Việt Nam):** Dấu chấm **`.`** ngăn cách hàng nghìn, không hiển thị phần thập phân lẻ, kèm đơn vị `VNĐ` hoặc `đ` (ví dụ: `+1.000.000 VNĐ`, `-30.000 VNĐ`). Số tiền luôn căn phải bằng font `tabular-nums`.
  - **Quy tắc đọc số thông minh khi nhập (hỗ trợ cả thói quen gõ `.` và `,`):**
    - Hỗ trợ hậu tố viết tắt (không phân biệt hoa/thường): `k` / `nghìn` ($\times 1.000$, vd `30k` = `30.000 VNĐ`); `tr` / `m` / `triệu` ($\times 1.000.000$, vd `1tr` = `1.000.000 VNĐ`).
    - Nếu có hậu tố (`k`, `tr`) và phần sau dấu `.` hoặc `,` có **1–2 chữ số** (vd: `1,5tr` hoặc `1.5tr`, `2,5k`): hiểu dấu đó là **thập phân** $\rightarrow$ `1.500.000 VNĐ` / `2.500 VNĐ`.
    - Nếu là nhóm **3 chữ số hàng nghìn** (vd: `30.000`, `30,000`, `1.500.000`, `1,500,000`): hiểu là **dấu ngăn cách hàng nghìn** $\rightarrow$ `30.000 VNĐ` / `1.500.000 VNĐ`.
- **Cho phép sửa & xóa giao dịch dễ dàng:**
  - Bấm trực tiếp vào bất kỳ giao dịch nào trên Lịch hoặc Danh sách để **sửa nhanh** (sửa ghi chú, số tiền, đổi loại trong 4 loại Thu/Chi/Góp quỹ/Tiêu quỹ, hoặc đổi sang ngày khác `DD/MM/YYYY` nếu nhập nhầm ngày) với cập nhật tức thì (Optimistic UI).

### 4.3. Quản lý giao dịch (Danh sách, Lọc & Nhập/Xuất Excel)
- Xem danh sách toàn bộ giao dịch theo tháng hoặc khoảng ngày (định dạng `DD/MM/YYYY`, không hiện giờ/phút/giây).
- Lọc nhanh theo: **Từ khóa ghi chú**, **Loại (Tất cả / Thu cá nhân / Chi cá nhân / Góp quỹ / Tiêu quỹ)** *(và lọc theo Danh mục ở Giai đoạn 2)*.
- Sửa/Xóa nhanh; có thông báo xác nhận hoặc hoàn tác (Undo) tránh xóa nhầm.
- **Nhập giao dịch hàng loạt từ file Excel (`.xlsx`, `.xls`, `.csv`):**
  - Xử lý 100% tại trình duyệt bằng thư viện `xlsx` (lazy-load chỉ khi mở chức năng nhập, không làm chậm trang lúc mới tải).
  - Hỗ trợ tải **file Excel mẫu** gồm 3 cột đơn giản ở Giai đoạn 1: `Ngày (DD/MM/YYYY)` | `Ghi chú` | `Số tiền` *(hỗ trợ đúng quy tắc `+`, `-`, `q+`/không dấu và `30k`, `1tr`, `1.500.000`)*.
  - Hiển thị **bảng xem trước (Preview)** đánh dấu dòng hợp lệ / dòng lỗi + màu phân loại tương ứng trước khi lưu.
  - Lưu hàng loạt lên Supabase trong **1 request duy nhất (Bulk Insert)** và tự động làm mới lịch tháng + Dashboard.
- **Xuất dữ liệu ra Excel (`.xlsx`):** Cho phép tải về toàn bộ hoặc theo tháng đang xem để sao lưu cá nhân (ngày định dạng `DD/MM/YYYY`, kèm cột loại giao dịch).

### 4.4. Dashboard Tổng quan (Tách 2 khối Cá nhân & Quỹ chung riêng)
- **Bộ lọc thời gian 3 chế độ (`Ngày` / `Tuần` / `Tháng`):**
  - **Theo Tháng (mặc định):** Tổng hợp từ ngày `01` đến ngày cuối tháng đang chọn + biểu đồ xu hướng qua các tháng trong năm (`Th01` – `Th12`).
  - **Theo Tuần (Thứ 2 – Chủ nhật):** Cho phép chọn từng tuần hoặc xem biểu đồ so sánh các tuần của tháng.
  - **Theo Ngày:** Chọn 1 ngày cụ thể để xem tổng kết ngày đó hoặc xem biểu đồ từng ngày (`01` – `31`) trong tháng.
- **Quy tắc xử lý Tuần giao giữa 2 tháng (Cross-month Week):**
  - Mỗi tuần luôn tính trọn vẹn **7 ngày (Thứ 2 $\rightarrow$ Chủ nhật)** để không bị cắt đứt chi tiêu cuối tuần.
  - **Hiển thị nhãn rõ khoảng ngày:** Ghi rõ ngày bắt đầu – kết thúc theo chuẩn `DD/MM` (vd: `Tuần 30/11 – 06/12`), giúp nhận biết ngay tuần đang vắt qua 2 tháng.
  - **Phân bổ tuần về đúng 1 tháng duy nhất (theo chuẩn đa số ngày / Thứ 5):** Một tuần giao tháng có **$\ge 4$ ngày nằm trong tháng nào** (tức ngày **Thứ 5** rơi vào tháng đó) thì tuần đó được xếp vào danh sách tuần của tháng đó (tránh hiện trùng 1 tuần ở cả 2 tháng).
  - **Không cộng dồn tuần để ra tổng tháng:** Báo cáo **Tháng** luôn tính trực tiếp các giao dịch từ `01` đến `ngày cuối tháng`, còn báo cáo **Tuần** tính trọn vẹn 7 ngày của tuần đó — đảm bảo số liệu cả 2 chế độ đều chính xác tuyệt đối.
- **Khối 1 – Tài chính Cá nhân (theo kỳ đang xem):**
  - **Tổng Thu cá nhân** (Xanh lá), **Tổng Chi cá nhân** (Đỏ), **Đã góp vào Quỹ** (Xanh dương), **Số dư Cá nhân còn lại** (`= Tổng Thu - Tổng Chi cá nhân - Đã góp Quỹ`).
  - Biểu đồ dòng tiền Thu – Chi cá nhân theo `Ngày` / `Tuần` / `Tháng`. *(Biểu đồ tròn cơ cấu chi tiêu theo danh mục sẽ bật ở Giai đoạn 2).*
- **Khối 2 – Báo cáo riêng Quỹ chung (theo kỳ đang xem):**
  - **Tổng đã góp Quỹ** (Xanh dương), **Tổng đã tiêu từ Quỹ** (Tím), **Số dư Quỹ hiện tại** (`= Tổng góp - Tổng tiêu Quỹ`).
  - Danh sách & biểu đồ chi tiêu riêng của Quỹ theo `Ngày` / `Tuần` / `Tháng` để theo dõi minh bạch tách biệt hoàn toàn với chi tiêu cá nhân.

### 4.5. Danh mục (Tự phân loại không AI) & Ngân sách (Chia giai đoạn)
- **Danh mục – Chia 2 giai đoạn để tối ưu tốc độ & dễ mở rộng:**
  - **Giai đoạn 1 (làm ngay):** Tạm ẩn toàn bộ giao diện Danh mục để nhập liệu trên Lịch & Excel nhanh nhất. Trong Database vẫn tạo sẵn cột `category_id` (cho phép `NULL`) trên bảng `transactions` để sau này mở rộng mà **không cần sửa cấu trúc bảng hay mất dữ liệu cũ**.
  - **Giai đoạn 2 (bổ sung sau):** Bật Danh mục 1 cấp phẳng + **Bộ từ khóa tự động phân loại danh mục 0ms (Rule-based, không dùng AI API)** dựa vào nội dung Ghi chú (vd: *phở/cơm/cafe $\rightarrow$ Ăn uống*, *xăng/grab $\rightarrow$ Di chuyển*, *điện/nước/wifi $\rightarrow$ Hóa đơn*...), cho phép người dùng tự thêm/sửa bộ từ khóa cá nhân và bật biểu đồ tròn theo danh mục.
- **Ngân sách tháng tối giản:** Bỏ đặt hạn mức chi tiết cho từng danh mục. Chỉ giữ **1 Hạn mức tổng chi tiêu cả tháng** (tùy chọn bật/tắt trong Cài đặt) để hiện 1 thanh tiến trình tổng trên Dashboard.

---

## 5. Thiết kế Cơ sở dữ liệu (Supabase PostgreSQL)
1. **`categories`**
   - `id` (uuid, PK), `user_id` (uuid), `name` (text), `type` (`'income' | 'expense'`), `color` (text), `created_at` (timestamptz)
2. **`transactions`**
   - `id` (uuid, PK), `user_id` (uuid), `category_id` (uuid, FK nullable -> `categories.id` on delete set null), `amount` (numeric(15,2) check `amount > 0`), `type` (`'income' | 'expense' | 'fund_in' | 'fund_out'`), `transaction_date` (date), `note` (text), `created_at` (timestamptz)
   - Index: `(user_id, transaction_date)` để load lịch tháng và báo cáo nhanh.
3. **`daily_notes`**
   - `id` (uuid, PK), `user_id` (uuid), `note_date` (date), `content` (text), `pin_type` (`'none' | 'weekly' | 'monthly'`), `created_at` (timestamptz)
4. **`monthly_settings`** *(tùy chọn nếu bật hạn mức tổng tháng)*
   - `id` (uuid, PK), `user_id` (uuid), `year` (int), `month` (int), `budget_limit` (numeric(15,2))

---

## 6. Lộ trình triển khai
1. **Bước 1 – Khởi tạo dự án:** Tạo project React + Vite + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query tại `f:\VibeCode\CashFlow` (đã cài sẵn `impeccable` và `taste-skill` trong `.agents/skills/`).
2. **Bước 2 – Thiết lập Supabase:** Tạo project tại region **Singapore (`ap-southeast-1`)**, bật Google OAuth provider, chạy script SQL tạo bảng + RLS khóa cứng 1 Gmail.
3. **Bước 3 – Xác thực & Bảo mật:** Làm màn hình Login Google + guard kiểm tra session & email whitelist.
4. **Bước 4 – Xây module Lịch tháng kiểu Excel:** Lưới lịch cả tháng chính xác (Thứ/Ngày/Tháng/Năm định dạng `DD/MM/YYYY`) + chia vùng tiền vào/góp (trên: Thu cá nhân Xanh lá, Góp quỹ Xanh dương) & tiền tiêu (dưới: Chi cá nhân Đỏ, Tiêu quỹ Tím) + ô nhập liệu cú pháp `Ghi chú: [+| -| q+| không dấu] số tiền` bằng Regex + Optimistic UI (`Enter` lưu tức thì 0ms) + ghi chú ngày.
5. **Bước 5 – Xây Dashboard (Cá nhân & Quỹ riêng), Giao dịch & Nhập/Xuất Excel:** Tổng Thu/Chi/Góp quỹ/Số dư cá nhân + Báo cáo riêng Quỹ chung, biểu đồ dòng tiền Recharts, bảng lịch sử lọc/tìm kiếm tức thì trên client cache, Sửa/Xóa giao dịch, Nhập hàng loạt / Xuất file Excel (`.xlsx`), và Hạn mức tổng tháng (tùy chọn).
6. **Bước 6 – Tối ưu Laptop & Deploy:** Kiểm tra trải nghiệm mượt mà trên màn hình Laptop/Desktop, đẩy lên GitHub, deploy lên **Cloudflare Pages** (hoặc Vercel) và cấu hình Redirect URL cho Google OAuth. *(Giai đoạn sau: bổ sung Bộ từ khóa tự phân loại Danh mục 0ms + giao diện điện thoại trên cùng logic/DB sẵn có).*

---

## 7. Hướng dẫn sử dụng UI Skills trong `.agents/skills/` khi build bằng Codex
Cả hai skill đã được cài đặt sẵn trong thư mục chuẩn `.agents/skills/` để **Codex** tự động nhận diện (hoặc được gọi trực tiếp qua tên `$impeccable` / `$design-taste-frontend`).

### 7.1. Dùng `impeccable` (`.agents/skills/impeccable/SKILL.md`) — Trục chính cho App UI
- **Mode khuyến nghị:** **`Operate`** (tập trung vào tốc độ quét mắt, độ tương phản 4 màu Thu/Chi/Góp quỹ/Tiêu quỹ, căn lề số `tabular-nums`, khoảng trống bảng tính rõ ràng, không rườm rà).
- **Quy trình chuẩn với Codex:**
  1. **Khởi tạo ngữ cảnh sản phẩm (lần đầu):** Nhắc Codex chạy `$impeccable init` (hoặc tự chạy `.agents/skills/impeccable/scripts/impeccable.cmd context` trên Windows) để tạo `PRODUCT.md` & thiết lập design tokens.
  2. **Lên khung UI trước khi code:** Dùng `$impeccable shape` cho màn hình Lịch tháng kiểu Excel và Dashboard tách 2 khối (Cá nhân + Quỹ chung).
  3. **Kiểm tra & hoàn thiện sau khi dựng UI:**
     - `$impeccable critique` / `$impeccable audit` — Rà soát lỗi tương phản màu (Xanh lá / Đỏ / Xanh dương / Tím), kích thước chữ, keyboard navigation (`Tab`/`Enter`), trạng thái rỗng/lỗi.
     - `$impeccable distill` — Lược bỏ chi tiết thừa nếu màn hình bị rối.
     - `$impeccable polish` — Tinh chỉnh spacing, đường kẻ bảng lịch và hoàn thiện cuối trước khi deploy.
  - *(Lưu ý trên Windows: Impeccable dùng launcher `.agents/skills/impeccable/scripts/impeccable.cmd`, đọc thêm `.agents/skills/impeccable/reference/craft-floor.md` trước khi sửa UI).*

### 7.2. Dùng `taste-skill` (`.agents/skills/taste-skill/SKILL.md`, tên skill: `design-taste-frontend`)
- **Vai trò cho TIENTUI:** Dùng để giữ **kỷ luật thẩm mỹ, tránh giao diện AI rập khuôn** (typography gọn gàng, căn lề hai bên đều nhau, hover micro-interaction mượt, kiểm tra thực tế trên màn hình laptop `1440x900` và `1024px`).
- **Lưu ý quan trọng:** `design-taste-frontend` được thiết kế mạnh về landing page/website giới thiệu; vì vậy khi prompt cho Codex, hãy **lấy chuẩn spacing, typography, chống AI-slop của `design-taste-frontend`**, nhưng giữ nguyên **Mode `Operate` của `impeccable`** (không thêm hiệu ứng WebGL/shader hay bố cục landing page vào ứng dụng lịch chi tiêu).

### 7.3. Prompt mẫu để copy cho Codex lúc bắt đầu xây dựng
```text
Đọc PLAN.md và tuân thủ kiến trúc trong đó.
Khi thiết kế và code giao diện cho TIENTUI:
1. Sử dụng skill `impeccable` ở chế độ Operate (chạy .agents/skills/impeccable/scripts/impeccable.cmd context và đọc craft-floor.md trước khi sửa UI).
2. Kết hợp chuẩn thẩm mỹ, typography, căn lề đều và kiểm tra viewport laptop 1440px/1024px từ skill `design-taste-frontend` (.agents/skills/taste-skill/SKILL.md), không dùng hiệu ứng landing page rườm rà.
3. Thực hiện Bước 1 -> Bước 4 trước (Khởi tạo project + Supabase schema/RLS + Login Google + Lịch tháng kiểu Excel với 4 màu & cú pháp nhập nhanh).
```
