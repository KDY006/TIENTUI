# TIENTUI

TIENTUI là sổ thu chi cá nhân và quỹ chung. Lịch tháng là màn hình chính để ghi giao dịch, xem lại các khoản trong ngày và lưu ghi chú cho từng tuần.

## Chạy dự án trên máy

**Yêu cầu** [Node.js](https://nodejs.org/) 22.12 trở lên và npm.

### 1. Cài thư viện và chạy bản dùng thử

Mở terminal tại thư mục dự án, nơi có `package.json`, rồi chạy:

```sh
npm ci
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173). Nếu cổng đã được dùng, mở URL mà Vite in trong terminal. Nhấn `Ctrl+C` để dừng máy chủ.

Khi cả ba biến Supabase đều chưa được thiết lập, ứng dụng mở **Bản dùng thử**. Bạn có thể thử nhập giao dịch, chỉnh ghi chú và nhập/xuất Excel ngay. Các thay đổi ở chế độ này được lưu trong trình duyệt, theo địa chỉ đang mở.

### 2. Kết nối Supabase nếu muốn sử dụng dữ liệu thật

1. Tạo dự án Supabase ở **Southeast Asia (Singapore)**. Mở [supabase/schema.sql](supabase/schema.sql), thay `YOUR_GMAIL@gmail.com` bằng Gmail được cấp quyền, rồi chạy SQL trong **SQL Editor**. Nếu đang nâng cấp cơ sở dữ liệu cũ để bổ sung ghi chú tuần, chạy [supabase/weekly-notes.sql](supabase/weekly-notes.sql).
2. Trong Google Cloud, tạo OAuth client loại **Web application**. Thêm callback do Supabase cung cấp vào **Authorized redirect URIs**, thường là `https://PROJECT_REF.supabase.co/auth/v1/callback`. Nếu OAuth consent screen đang ở chế độ **Testing**, thêm Gmail đã chọn vào **Test users**.
3. Bật provider **Google** trong Supabase Authentication và nhập Client ID cùng Client Secret. Trong **URL Configuration**, đặt **Site URL** thành `http://localhost:5173/` và thêm chính URL đó vào **Redirect URLs**. Dùng đúng host và cổng bạn mở trong trình duyệt.
4. Sao chép [.env.example](.env.example) thành `.env.local`. Trên PowerShell, chạy `Copy-Item .env.example .env.local`. Trên Bash, chạy `cp .env.example .env.local`. Điền ba giá trị sau.

| Biến | Giá trị |
| --- | --- |
| `VITE_SUPABASE_URL` | URL dự án Supabase |
| `VITE_SUPABASE_ANON_KEY` | Khóa publishable hoặc anon của dự án |
| `VITE_ALLOWED_EMAIL` | Gmail đã khai báo trong `supabase/schema.sql` |

5. Khởi động lại `npm run dev`, mở đúng URL đã thêm trong Supabase và đăng nhập bằng Gmail được cấp quyền.

Các biến `VITE_*` được đưa vào mã chạy trên trình duyệt. Hãy giữ Google Client Secret và khóa `service_role` ở phía dịch vụ. `.env.local` đã được đưa vào `.gitignore`. Chính sách RLS kiểm tra tài khoản và quyền sở hữu dữ liệu trong Supabase. [Đăng nhập Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Cấu hình URL chuyển hướng](https://supabase.com/docs/guides/auth/redirect-urls)

### 3. Kiểm thử và xem bản build local

| Lệnh | Mục đích |
| --- | --- |
| `npm test` | Chạy unit test với Vitest |
| `npm run build` | Kiểm tra TypeScript và tạo bản build trong `dist/` |
| `npm run preview` | Mở bản build để kiểm tra trên máy, thường tại `http://localhost:4173` |

Để xem bản build với dữ liệu mẫu, chạy `npm run build -- --mode demo` khi chưa thiết lập các biến Supabase, rồi chạy `npm run preview`. Để thử đăng nhập Google từ bản preview, thêm URL preview vào Redirect URLs của Supabase và mở đúng địa chỉ đó.

## Tính năng chính

- **Lịch tháng** hiển thị đủ các ngày Thứ Hai–Chủ Nhật, gồm ngày của tháng liền kề. Bấm vào giao dịch để sửa hoặc xóa. Cột cuối lưu ghi chú tuần và hiển thị cùng nội dung khi tuần đó nằm trên hai tháng.
- **Nhập nhanh** theo cú pháp `Ghi chú: số tiền`. Ứng dụng hiểu `30k`, `1,5tr`, `2tr9`, `1tr053k` và `101.148đ`.
- **Danh sách giao dịch** hỗ trợ tìm kiếm, lọc theo loại và khoảng ngày, nhập Excel hoặc CSV, xuất Excel. Bảng xem trước cho biết số dòng, địa chỉ ô và lý do của từng lỗi.
- **Tổng quan** tách số liệu cá nhân và quỹ chung, có chế độ Ngày, Tuần, Tháng và hạn mức chi theo tháng.
- **Cài đặt** có thao tác xóa toàn bộ giao dịch qua các kỳ, với cảnh báo và câu xác nhận. Nút đổi nền sáng/tối và đồng hồ giờ Việt Nam nằm trên thanh đầu trang.

### Cú pháp nhập nhanh

| Ví dụ | Loại giao dịch |
| --- | --- |
| `Lương: +15tr` | Thu cá nhân |
| `Cà phê: -30k` | Chi cá nhân |
| `Góp quỹ: q+2tr` | Góp quỹ |
| `Ăn tối:q-250k` | Tiêu quỹ |

### Quy ước dữ liệu

- Ngày hiển thị theo `DD/MM/YYYY`. Báo cáo tháng chỉ tính các giao dịch thuộc tháng đó, kể cả khi lịch hiển thị thêm ngày liền kề.
- Báo cáo tuần tính từ Thứ Hai đến Chủ Nhật. Tuần giao tháng được xếp theo tháng chứa Thứ Năm.
- Góp quỹ giảm số dư cá nhân và tăng số dư quỹ. Tiêu quỹ chỉ giảm số dư quỹ. Hạn mức tháng tính trên tổng chi cá nhân và tiêu quỹ.
- Nhập Excel đọc trang tính đầu tiên. Khi xác nhận, ứng dụng chỉ ghi các dòng hợp lệ.

## Công nghệ và cấu trúc

- **Giao diện** React, TypeScript, Vite, Tailwind CSS và shadcn/ui.
- **Dữ liệu** TanStack Query và Supabase PostgreSQL, với Google OAuth và Row Level Security.
- **Báo cáo và bảng tính** Recharts và SheetJS, được tải khi dùng tính năng tương ứng.

| Đường dẫn | Nội dung |
| --- | --- |
| [src/features/](src/features/) | Lịch, giao dịch, tổng quan và cài đặt |
| [src/components/](src/components/) | Thành phần giao diện và form dùng chung |
| [src/lib/](src/lib/) | Xử lý ngày, tiền, bảng tính và truy cập dữ liệu |
| [supabase/](supabase/) | Schema cơ sở dữ liệu và SQL cập nhật |
| [public/](public/) | Logo và biểu tượng ứng dụng |

Xem [PLAN.md](PLAN.md) để biết đặc tả sản phẩm và [DESIGN.md](DESIGN.md) để biết quy ước giao diện.
