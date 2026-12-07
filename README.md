# TIENTUI

Sổ tài chính cá nhân và quỹ chung. Lịch tháng là màn hình ghi sổ chính. Gõ `Cà phê: -30k` trong ô ngày rồi nhấn Enter. Bấm vào giao dịch để sửa hoặc xóa, hoặc dùng biểu tượng ghi chú để lưu lời nhắc cho ngày đó. Cột cuối của lịch dùng để ghi các việc đáng nhớ trong tuần.

## Chạy trên máy

Yêu cầu Node.js 22.12 trở lên.

```sh
npm ci
npm run dev
npm test
npm run build
```

Mở `http://localhost:5173`. Khi chưa có biến Supabase, máy chủ phát triển hiển thị **Bản dùng thử** với dữ liệu mẫu trong bộ nhớ trình duyệt. Bản build mặc định luôn mở màn hình đăng nhập khi chưa có phiên hợp lệ. Có thể dùng `npx vite build --mode demo` để kiểm tra bản tĩnh với dữ liệu mẫu.

## Cấu hình Supabase và Google

1. Tạo project Supabase ở **Southeast Asia (Singapore)**, mã vùng `ap-southeast-1`. [Vùng Supabase](https://supabase.com/docs/guides/platform/regions)
2. Trong [supabase/schema.sql](supabase/schema.sql), thay `YOUR_GMAIL@gmail.com` bằng Gmail duy nhất được phép. Chạy toàn bộ tệp từ **SQL Editor** của project. Các bảng chỉ cho phép tài khoản Google trùng Gmail và truy cập các hàng có `user_id` của tài khoản đó. Khi đổi Gmail, cần chạy lại tệp SQL và cập nhật cấu hình frontend.
3. Trong Google Cloud Console, cấu hình OAuth consent screen và tạo OAuth client loại **Web application**. Nếu consent screen đang ở trạng thái Testing, thêm Gmail đã chọn vào **Test users**. Ở **Authorized redirect URIs**, nhập callback được Supabase hiển thị, thường là `https://PROJECT_REF.supabase.co/auth/v1/callback`. Dùng Client ID và Client Secret để bật provider **Google** trong **Authentication → Sign In / Providers** của Supabase. Tắt các provider khác nếu project chỉ dùng cho TIENTUI. [Thiết lập đăng nhập Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
4. Trong **Authentication → URL Configuration**, đặt **Site URL** là URL ứng dụng chính thức. Thêm `http://localhost:5173/` và URL triển khai vào **Redirect URLs**, gồm dấu `/` cuối. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
5. Sao chép [.env.example](.env.example) thành `.env.local` và điền URL project, khóa `anon` hoặc publishable key và Gmail đã đặt trong SQL. Chạy lại Vite. Client Secret của Google nằm trong cấu hình Supabase. Khóa `service_role` không được dùng trong biến `VITE_*`.

## Cập nhật ghi chú tuần cho Supabase đã cấu hình

Chạy [supabase/weekly-notes.sql](supabase/weekly-notes.sql) một lần trong **SQL Editor** để tạo bảng ghi chú tuần. Bản cài mới dùng `supabase/schema.sql` đã có sẵn bảng này.

## Triển khai Cloudflare Pages

Đưa dự án lên kho GitHub của bạn rồi kết nối kho với Cloudflare Pages. Dùng `npm run build` với thư mục đầu ra `dist`. Khai báo ba biến `VITE_*` trong phần cấu hình build, triển khai lại và bổ sung URL chính thức vào Supabase. Kiểm tra đăng nhập với Gmail cho phép và xác nhận Gmail khác được đưa về màn hình đăng nhập. [Cấu hình build Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/)

## Quy ước báo cáo

- Góp quỹ giảm số dư cá nhân và tăng số dư quỹ. Tiêu quỹ chỉ giảm số dư quỹ.
- Hạn mức tháng dùng tổng **Chi cá nhân + Tiêu quỹ**. Khoản chuyển tiền vào quỹ không làm tăng tổng chi.
- Lịch hiển thị đủ ngày từ Thứ Hai đến Chủ Nhật, kể cả ngày của tháng liền kề. Ghi chú tuần dùng ngày Thứ Hai làm mốc.
- Báo cáo tháng lấy đúng các ngày trong tháng. Mỗi tuần tính đủ Thứ Hai đến Chủ Nhật và được xếp vào tháng có Thứ Năm của tuần đó.
- Excel đọc trang tính đầu tiên. Bảng xem trước ghi rõ dòng hợp lệ và dòng lỗi. Khi xác nhận, ứng dụng gửi toàn bộ dòng hợp lệ trong một lần ghi vào Supabase.
