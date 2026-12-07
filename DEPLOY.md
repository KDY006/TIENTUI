# Đưa TIENTUI lên Internet cho một người dùng

TIENTUI chạy trên Cloudflare Pages, dùng Supabase để lưu dữ liệu và Google để đăng nhập. Bạn sẽ đăng nhập bằng một Gmail, sau đó đóng đăng ký ở Supabase. Người khác có thể mở URL website. Quyền truy cập sổ tài chính được kiểm tra bằng Gmail, nhà cung cấp Google và mã người dùng trong cơ sở dữ liệu.

## Phương án miễn phí được chọn

- **Cloudflare Pages Free** phục vụ bản build Vite trong `dist/` qua CDN. Dùng tên miền `*.pages.dev` đi kèm và tích hợp GitHub. Với cấu hình tĩnh của TIENTUI, số lượt tải tài nguyên tĩnh không giới hạn và gói Free có 500 lượt build mỗi tháng. [Giá Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/) · [Giới hạn Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/)
- **Supabase Free tại Singapore (`ap-southeast-1`)** chạy PostgreSQL và Google Auth gần người dùng ở Việt Nam. Trình duyệt kết nối trực tiếp với Supabase. Gói Free có 500 MB cơ sở dữ liệu mỗi project và project có thể bị tạm dừng sau một tuần không hoạt động. Khi đó, mở lại project trong Dashboard trước khi dùng ứng dụng. [Vùng Supabase](https://supabase.com/docs/guides/platform/regions) · [Giá Supabase](https://supabase.com/pricing)

Giữ cả hai dịch vụ ở gói Free và dùng URL `pages.dev` để triển khai với chi phí thuê dịch vụ 0 đồng trong giới hạn các gói này.


## 1. Chuẩn bị dự án Supabase

1. Tạo project Supabase riêng cho TIENTUI. Chọn vùng **Southeast Asia (Singapore)** nếu phù hợp.
2. Mở [supabase/schema.sql](supabase/schema.sql). Trong bản sẽ chạy ở **SQL Editor**, thay `YOUR_GMAIL@gmail.com` bằng địa chỉ Gmail bạn thực sự dùng. Giữ placeholder trong bản commit lên GitHub.
3. Với project mới, chạy toàn bộ schema. Nếu đã có schema cũ thiếu bảng ghi chú tuần, chạy [weekly-notes.sql](supabase/weekly-notes.sql).
4. Nếu cần chuyển dữ liệu từ bản dùng thử, chạy thêm [import-local-ledger.sql](supabase/import-local-ledger.sql) sau khi có đầy đủ bảng.
5. Lấy **Project URL** và khóa **publishable** hoặc **anon** để cấu hình frontend.

## 2. Thiết lập đăng nhập bằng Google

1. Trong Google Cloud Console, tạo project, thiết lập **Google Auth Platform** và chọn đối tượng **External** nếu dùng Gmail cá nhân. Nếu dùng chế độ **Testing**, thêm Gmail của bạn vào **Test users**.
2. Tạo OAuth client loại **Web application**. Trong **Authorized redirect URIs**, dán callback lấy từ màn hình cấu hình Google provider trong Supabase. URL thường là `https://PROJECT_REF.supabase.co/auth/v1/callback`.
3. Vào **Supabase → Authentication → Sign In / Providers**, bật **Google** và nhập Client ID cùng Client Secret. Với project chỉ dành cho TIENTUI, để Google là provider duy nhất và tắt đăng nhập ẩn danh.
4. Trong **Authentication → URL Configuration**, tạm đặt **Site URL** là `http://localhost:5173/`. Thêm đúng URL đó vào **Redirect URLs**. Đây là địa chỉ ứng dụng nhận kết quả đăng nhập. Callback ở bước 2 là địa chỉ Google trả kết quả về Supabase.

[Tài liệu Google OAuth của Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Tài liệu Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## 3. Đăng nhập local lần đầu và đóng đăng ký

1. Trên PowerShell, chạy `Copy-Item .env.example .env.local` ở thư mục dự án. Điền các biến sau.

   | Biến | Giá trị |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project URL của Supabase |
   | `VITE_SUPABASE_ANON_KEY` | Khóa publishable hoặc anon |
   | `VITE_ALLOWED_EMAIL` | Cùng địa chỉ Gmail đã dùng trong SQL |

2. Chạy `npm ci` nếu chưa cài thư viện, rồi chạy `npm run dev`. Tạm bật **Allow new users to sign up** để Supabase tạo tài khoản cho lần đăng nhập đầu tiên.
3. Mở `http://localhost:5173/`, bấm **Đăng nhập bằng Google** và chọn Gmail của bạn. Kiểm tra Gmail hiện đúng trong **Supabase → Authentication → Users**.
4. Tắt **Allow new users to sign up** sau khi đã tạo tài khoản. Kiểm tra danh sách Users để xác nhận Gmail của bạn là tài khoản duy nhất trong project riêng này. Nếu có tài khoản lạ, kiểm tra dữ liệu liên quan trước khi xử lý vì thao tác xóa người dùng có thể kéo theo dữ liệu của họ.
5. Đăng xuất và đăng nhập lại bằng Gmail của bạn. Thử thêm một cửa sổ riêng tư với Gmail khác để xác nhận tài khoản đó bị từ chối trước khi công bố URL.

Google Client Secret nằm trong cấu hình Google provider của Supabase. Khóa `service_role` và khóa secret của Supabase chỉ dùng phía máy chủ. Các biến `VITE_*` xuất hiện trong mã frontend sau khi build. [Cài đặt đăng ký Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration)

## 4. Chuyển dữ liệu dùng thử đang có

Nếu bản local đã đăng nhập Google và dữ liệu đang nằm trong Supabase, đi thẳng đến mục 5. Dùng cùng project Supabase và cùng Gmail cho bản online để đọc cùng dữ liệu.

Nếu bản local còn hiện **Dữ liệu mẫu**, hãy chuyển dữ liệu trước khi dùng website online.

1. Mở đúng `http://localhost:5173/` bằng trình duyệt và hồ sơ đang chứa dữ liệu. Cùng một máy, `localhost`, `127.0.0.1` và mỗi cổng có vùng lưu riêng. Giữ dữ liệu trang trong trình duyệt cho đến khi đã đối chiếu xong.
2. Kiểm tra đã chạy [import-local-ledger.sql](supabase/import-local-ledger.sql) trong **SQL Editor** của đúng project Supabase sau khi tạo đầy đủ bảng.
3. Điền `.env.local` như mục 3 rồi dừng và chạy lại Vite. Nếu muốn Vite báo lỗi khi cổng 5173 đang bận, chạy `npm run dev -- --port 5173 --strictPort`. Mở lại đúng URL cũ và đăng nhập bằng Gmail được cấp quyền.
4. Vào **Cài đặt → Chuyển dữ liệu từ bản dùng thử → Chuyển vào Supabase**. Đợi thông báo hoàn tất. Ứng dụng sao chép giao dịch, ghi chú ngày, ghi chú tuần và hạn mức. Bản lưu trong trình duyệt được giữ để đối chiếu.
5. Kiểm tra các tháng có dữ liệu, ghi chú và hạn mức trước khi chuyển sang website online. Nếu nút chuyển chưa xuất hiện, kiểm tra lại địa chỉ, hồ sơ trình duyệt và trạng thái đăng nhập.


## 5. Deploy từ GitHub lên Cloudflare Pages

1. Chạy `npm test` và `npm run build`. Kiểm tra `git status --short` trước khi commit. Giữ `.env.example` trong repo và giữ `.env.local`, tệp Excel cá nhân cùng khóa bí mật trên máy.
2. Commit và push mã nguồn mới nhất lên nhánh muốn deploy trong repo GitHub. Có thể dùng repo riêng tư và cấp quyền Cloudflare chỉ cho repo này.
3. Mở **Cloudflare Dashboard → Workers & Pages**, chọn tạo ứng dụng **Pages** và kết nối GitHub. Chọn repo TIENTUI và đúng nhánh production, ví dụ `main`.
4. Dùng các cài đặt build sau.

   | Cài đặt | Giá trị |
   | --- | --- |
   | Root directory | Thư mục gốc repo, nơi có `package.json` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Node.js | `22.16.0` hoặc bản tương thích từ 22.12 trở lên |

5. Thêm ba biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` và `VITE_ALLOWED_EMAIL` vào môi trường **Production** của Pages. Dùng cùng ba giá trị đã thiết lập ở local để website truy cập đúng project và Gmail. Nếu đổi biến sau lần build đầu tiên, chạy lại deploy để Vite đưa giá trị mới vào bản build.
6. Sau khi deploy, lấy URL HTTPS thực tế do Pages cấp, ví dụ `https://tientui.pages.dev/`. Trong Supabase **URL Configuration**, đổi **Site URL** thành URL đó và thêm URL chính xác vào **Redirect URLs**. Giữ URL local nếu còn phát triển trên máy. Callback đăng ký ở Google vẫn trỏ về Supabase.

[Tích hợp Git trên Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Cài đặt build Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/)

Với project Supabase đã tồn tại, chạy [clear-user-data.sql](supabase/clear-user-data.sql) trong SQL Editor trước khi deploy phiên bản có chức năng xóa toàn bộ dữ liệu.

## 6. Kiểm tra website sau khi deploy

- Mở URL HTTPS trong cửa sổ riêng tư và xác nhận ứng dụng mở màn hình đăng nhập.
- Đăng nhập bằng Gmail được cấp quyền. Kiểm tra dữ liệu đã chuyển từ bản local và thử lưu một ghi chú.
- Đăng xuất và kiểm tra Gmail khác bị từ chối. Kiểm tra **Authentication → Users** vẫn chỉ có tài khoản dự kiến.
- Nếu bị lỗi callback, đối chiếu **callback Supabase** trong Google Cloud và **URL website** trong Redirect URLs của Supabase.
- Nếu đăng nhập được nhưng sổ trống, đối chiếu Gmail ở schema SQL với `VITE_ALLOWED_EMAIL` và kiểm tra bản local cùng bản deploy đang dùng chung Project URL.
