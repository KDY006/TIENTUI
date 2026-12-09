# TIENTUI

TIENTUI là sổ thu chi cá nhân và quỹ chung cho một người dùng. Lịch tháng là màn hình chính để ghi giao dịch, lưu ghi chú ngày và ghi chú tuần.

Ứng dụng chạy trực tuyến tại **[https://tientui.pages.dev/](https://tientui.pages.dev/)** (Cloudflare Pages + Supabase PostgreSQL + Google OAuth).

## Sử dụng và triển khai

- **Truy cập ứng dụng**: mở [https://tientui.pages.dev/](https://tientui.pages.dev/) và đăng nhập bằng Gmail được cấp quyền.
- **Hướng dẫn cấu hình & deploy**: xem chi tiết từng bước tại [DEPLOY.md](DEPLOY.md).

## Phát triển và kiểm thử trên máy (local)

Khi thêm hoặc chỉnh sửa tính năng, nên chạy và kiểm thử ngay trên máy để không tốn lượt build trên Cloudflare Pages; chỉ push lên GitHub khi đã hoàn thiện:

```sh
npm ci        # chỉ cần chạy lần đầu hoặc khi đổi package.json
npm run dev   # mở http://localhost:5173/
```

- **Chạy với dữ liệu thật**: giữ tệp `.env.local` (xem [.env.example](.env.example) và [DEPLOY.md](DEPLOY.md)); ứng dụng kết nối Supabase và đăng nhập Google như bản online.
- **Chạy với dữ liệu mẫu (không đụng dữ liệu thật)**: tạm xóa/đổi tên `.env.local` khi chạy `npm run dev`, hoặc build thử chế độ demo bằng `npm run build -- --mode demo` rồi `npm run preview`.
- **Kiểm tra trước khi push lên `main` để deploy**:
  ```sh
  npm test
  npm run build
  ```

## Tính năng chính

- **Lịch tháng** hiển thị đủ các ngày Thứ Hai–Chủ Nhật, gồm ngày của tháng liền kề. Bấm vào giao dịch để sửa hoặc xóa. Hỗ trợ ghi chú ngày (lặp lại hằng tuần/hằng tháng) và cột ghi chú tuần (hiển thị xuyên suốt khi tuần vắt qua hai tháng).
- **Nhập nhanh** theo cú pháp `Ghi chú: số tiền`. Ứng dụng hiểu `30k`, `1,5tr`, `2tr9`, `1tr053k` và `101.148đ`.
- **Danh sách giao dịch** hỗ trợ tìm kiếm, lọc theo loại và khoảng ngày, **Nhập / Xuất Excel** (`.xlsx`, `.xls`, `.csv`) cho cả giao dịch, ghi chú ngày, ghi chú tuần và bảng lịch 8 cột `T2–CN`. Bảng xem trước cho phép sửa hoặc bỏ qua từng dòng lỗi.
- **Tổng quan** tách số liệu cá nhân và quỹ chung theo `Ngày` / `Tuần` / `Tháng`, kèm biểu đồ và hạn mức chi theo tháng.
- **Cài đặt** có hạn mức chi tháng và thao tác xóa toàn bộ dữ liệu tài khoản với câu xác nhận. Thanh đầu trang có nút đổi nền sáng/tối và đồng hồ giờ Việt Nam.

### Cú pháp nhập nhanh

| Ví dụ | Kết quả |
| --- | --- |
| `Lương: +15tr` | Thu cá nhân |
| `Cà phê: -30k` | Chi cá nhân |
| `Góp quỹ: q+2tr` | Góp quỹ |
| `Ăn tối: q-250k` | Tiêu quỹ |
| `Dự trù: 250k` | Ghi chú ngày với nội dung `Dự trù: 250k` |

Ô nhập nhanh và tệp Excel dùng cùng quy tắc dấu. Trong bảng giao dịch Excel, đặt tiền tố ở cột **Số tiền**. Tệp xuất giữ các tiền tố này và lưu ghi chú trong trang tính **Ghi chú ngày**.

### Quy ước dữ liệu

- Ngày hiển thị theo `DD/MM/YYYY`. Báo cáo tháng chỉ tính các giao dịch thuộc tháng đó, kể cả khi lịch hiển thị thêm ngày liền kề.
- Báo cáo tuần tính từ Thứ Hai đến Chủ Nhật. Tuần giao tháng được xếp theo tháng chứa Thứ Năm.
- Góp quỹ giảm số dư cá nhân và tăng số dư quỹ. Tiêu quỹ chỉ giảm số dư quỹ. Hạn mức tháng tính trên tổng chi cá nhân và tiêu quỹ.

## Công nghệ và cấu trúc

- **Giao diện**: React, TypeScript, Vite, Tailwind CSS và shadcn/ui.
- **Dữ liệu**: TanStack Query và Supabase PostgreSQL, với Google OAuth và Row Level Security (khóa 1 Gmail).
- **Báo cáo và bảng tính**: Recharts và SheetJS (`xlsx`).

| Đường dẫn | Nội dung |
| --- | --- |
| [src/features/](src/features/) | Lịch, giao dịch, tổng quan và cài đặt |
| [src/components/](src/components/) | Thành phần giao diện và form dùng chung |
| [src/lib/](src/lib/) | Xử lý ngày, tiền, bảng tính và truy cập dữ liệu |
| [supabase/](supabase/) | Schema cơ sở dữ liệu và SQL cập nhật |
| [public/](public/) | Logo và biểu tượng ứng dụng |

Xem [DEPLOY.md](DEPLOY.md) để quản lý triển khai, [PLAN.md](PLAN.md) để biết đặc tả sản phẩm và [DESIGN.md](DESIGN.md) để biết quy ước giao diện.
