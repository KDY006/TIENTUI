# Đưa TIENTUI lên Internet cho một người dùng

TIENTUI chạy trên Cloudflare Pages, dùng Supabase để lưu dữ liệu và Google để đăng nhập. Bạn sẽ đăng nhập bằng một Gmail duy nhất, sau đó khóa đăng ký ở Supabase. Người khác có thể mở URL website, nhưng quyền truy cập sổ tài chính được kiểm tra bằng Gmail, nhà cung cấp Google và mã người dùng trong cơ sở dữ liệu.

## Phương án miễn phí được chọn

- **Cloudflare Pages Free** phục vụ bản build Vite trong `dist/` qua CDN. Dùng tên miền `*.pages.dev` đi kèm và tích hợp GitHub. Với cấu hình tĩnh của TIENTUI, số lượt tải tài nguyên tĩnh không giới hạn và gói Free có 500 lượt build mỗi tháng. [Giá Cloudflare Pages](https://developers.cloudflare.com/pages/functions/pricing/) · [Giới hạn Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/)
- **Supabase Free tại Singapore (`ap-southeast-1`)** chạy PostgreSQL và Google Auth gần người dùng ở Việt Nam. Trình duyệt kết nối trực tiếp với Supabase. Gói Free có 500 MB cơ sở dữ liệu mỗi project và project có thể bị tạm dừng sau một tuần không hoạt động; khi đó chỉ cần vào Dashboard bấm mở lại trước khi dùng ứng dụng. [Vùng Supabase](https://supabase.com/docs/guides/platform/regions) · [Giá Supabase](https://supabase.com/pricing)

Giữ cả hai dịch vụ ở gói Free và dùng URL `*.pages.dev` để vận hành với chi phí 0 đồng trong giới hạn các gói này.

---

## 1. Tạo tài khoản và chuẩn bị dự án Supabase

1. **Tạo tài khoản và Organization trên Supabase** *(bỏ qua nếu đã có)*:
   - Truy cập [https://supabase.com/dashboard](https://supabase.com/dashboard).
   - Bấm **Sign up** (khuyên chọn **Continue with GitHub** để dùng chung tài khoản GitHub cho tiện, hoặc đăng ký bằng email rồi xác nhận email).
   - Ở bước tạo **Organization**, đặt tên (ví dụ `TIENTUI`), chọn **Type** là `Personal` và **Plan** là **Free – $0/month**, rồi bấm **Create organization**.
2. **Tạo Project Supabase mới**:
   - Tại [https://supabase.com/dashboard](https://supabase.com/dashboard), bấm **New project**.
   - Chọn Organization vừa tạo và điền:
     - **Project name**: ví dụ `tientui`
     - **Database Password**: nhập mật khẩu mạnh (hoặc bấm **Generate a password**) và lưu riêng nếu sau này cần truy cập DB trực tiếp.
     - **Region**: chọn **Southeast Asia (Singapore)** (`ap-southeast-1`).
   - Bấm **Create new project** và chờ 1–2 phút đến khi trạng thái dự án chuyển sang `Active`.
3. **Chạy SQL khởi tạo bảng và phân quyền (RLS)**:
   - Ở thanh menu bên trái của project, chọn **SQL Editor** → bấm **New query** (biểu tượng `+`).
   - Mở tệp [supabase/schema.sql](supabase/schema.sql) trên máy, sao chép toàn bộ nội dung dán vào khung soạn thảo SQL.
   - Kiểm tra dòng `YOUR_GMAIL@gmail.com` trong khung SQL và thay đúng bằng địa chỉ Gmail bạn sẽ dùng để đăng nhập. *(Nếu commit code lên GitHub công khai, nên giữ lại placeholder `YOUR_GMAIL@gmail.com` trong file trên GitHub; nếu dùng repo riêng tư thì chú ý đồng bộ đúng Gmail với `VITE_ALLOWED_EMAIL`.)*
   - Bấm **Run** (hoặc `Ctrl + Enter`), xác nhận kết quả hiện `Success. No rows returned`.
   - *(Chỉ khi nâng cấp từ project cũ)*: nếu DB cũ chưa có bảng ghi chú tuần thì chạy thêm [supabase/weekly-notes.sql](supabase/weekly-notes.sql); nếu DB cũ chưa có hàm xóa toàn bộ dữ liệu thì chạy thêm [supabase/clear-user-data.sql](supabase/clear-user-data.sql) (project mới chạy [supabase/schema.sql](supabase/schema.sql) hiện tại đã có sẵn cả hai).
4. **Cài sẵn hàm chuyển dữ liệu dùng thử** *(nếu có dữ liệu local muốn giữ ở Mục 4)*:
   - Bấm **New query** mở tab SQL mới, dán toàn bộ nội dung [supabase/import-local-ledger.sql](supabase/import-local-ledger.sql) → bấm **Run** → xác nhận báo `Success`.
5. **Lấy Project URL và khóa công khai cho frontend**:
   - **Project URL** (`https://<PROJECT_REF>.supabase.co`): bấm nút **Connect** ở thanh trên cùng của project (hoặc vào **Project Settings → Data API** / **Integrations → Data API**) để sao chép.
   - **Publishable / Anon Key**: ở menu trái vào **Project Settings → API Keys**, sao chép **Publishable key** (`sb_publishable_...`) hoặc khóa **anon public** (trong tab *Legacy API Keys*). Tuyệt đối **không** dùng `Secret key` hay `service_role`.

---

## 2. Tạo project Google Cloud và thiết lập đăng nhập bằng Google

1. **Lấy trước Callback URL từ Supabase**:
   - Mở tab **Supabase** → menu trái chọn **Authentication → Sign In / Providers**.
   - Kéo xuống mục **Auth Providers**, bấm vào **Google** → bật công tắc **Enable Sign in with Google**.
   - Sao chép dòng **Callback URL (for OAuth)** (có dạng `https://<PROJECT_REF>.supabase.co/auth/v1/callback`). Giữ nguyên tab này để lát dán Client ID và Client Secret.
2. **Truy cập Google Cloud Console và tạo Project mới**:
   - Truy cập [https://console.cloud.google.com/](https://console.cloud.google.com/) và đăng nhập bằng tài khoản Google của bạn (nếu lần đầu vào Google Cloud, tích đồng ý điều khoản dịch vụ rồi bấm **Agree and Continue**).
   - Ở thanh trên cùng bên cạnh chữ *Google Cloud*, bấm vào ô chọn project (**Select a project**) → bấm **New Project** (góc trên bên phải cửa sổ).
   - Điền **Project name** (ví dụ `TIENTUI`), giữ **Location** là `No organization` → bấm **Create**.
   - Đợi thông báo tạo xong ở góc phải rồi bấm **Select Project** (hoặc chọn lại project `TIENTUI` ở menu dropdown trên cùng).
3. **Thiết lập Google Auth Platform (màn hình đồng ý đăng nhập)**:
   - Tại ô tìm kiếm trên cùng hoặc menu trái (`☰`), tìm và mở **Google Auth Platform** (nếu hiện màn hình giới thiệu, bấm **Get started**):
     - **App Information**: nhập **App name** (ví dụ `TIENTUI`), chọn **User support email** là Gmail của bạn → bấm **Next**.
     - **Audience**: chọn **External** (bắt buộc với Gmail cá nhân `@gmail.com`) → bấm **Next**.
     - **Contact Information**: nhập Gmail của bạn vào **Email addresses** → bấm **Next**.
     - **Finish**: tích đồng ý *Google API Services User Data Policy* → bấm **Continue** → **Create**.
   - **Thêm Gmail được phép đăng nhập khi app đang ở chế độ Testing**:
     - Ở menu trái của **Google Auth Platform**, chọn **Audience**.
     - Tại mục **Test users**, bấm **+ Add users** → nhập chính xác Gmail của bạn → bấm **Save**.
     - *(Ghi chú: ở chế độ **Testing**, chỉ các Gmail nằm trong **Test users** mới bấm đăng nhập qua Google được. Nếu sau này muốn thử màn hình từ chối bằng Gmail lạ mà không bị Google chặn trước, bạn có thể bấm **Publish App** tại trang **Audience** — dữ liệu vẫn an toàn vì Supabase RLS và frontend đều chỉ cho phép duy nhất Gmail của bạn.)*
4. **Tạo OAuth Client ID (Web application)**:
   - Ở menu trái của **Google Auth Platform**, chọn **Clients** → bấm **+ Create client** (hoặc vào **APIs & Services → Credentials → + Create credentials → OAuth client ID**).
   - **Application type**: chọn **Web application**.
   - **Name**: ví dụ `TIENTUI Web`.
   - **Authorized JavaScript origins**: bấm **+ Add URI**, nhập `http://localhost:5173` (không có dấu `/` ở cuối).
   - **Authorized redirect URIs**: bấm **+ Add URI**, dán **Callback URL** đã sao chép từ Supabase (`https://<PROJECT_REF>.supabase.co/auth/v1/callback`).
   - Bấm **Create**. Cửa sổ sẽ hiển thị **Client ID** và **Client Secret** — hãy sao chép cả hai (có thể bấm **Download JSON** để lưu dự phòng trên máy, **không** đưa file này lên GitHub).
5. **Nhập khóa vào Supabase và đặt Redirect URL local**:
   - Quay lại tab **Supabase → Authentication → Sign In / Providers → Google**: dán **Client ID** và **Client Secret** vào hai ô tương ứng → bấm **Save**.
   - Kiểm tra mục **User Signups** ngay trên trang **Sign In / Providers**: giữ Google là phương thức đăng nhập duy nhất và tắt **Allow anonymous sign-ins** (nếu đang bật).
   - Ở menu trái, vào **Authentication → URL Configuration**:
     - **Site URL**: tạm nhập `http://localhost:5173/`
     - **Redirect URLs**: bấm **Add URL** → nhập `http://localhost:5173/` (giữ đúng dấu `/` ở cuối) → bấm **Save changes**.

[Tài liệu Google OAuth của Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Tài liệu Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

---

## 3. Đăng nhập local lần đầu và đóng đăng ký

1. **Tạo tệp biến môi trường `.env.local`**:
   - Mở PowerShell tại thư mục gốc dự án (nơi chứa `package.json`), chạy:
     ```powershell
     Copy-Item .env.example .env.local
     ```
   - Mở tệp `.env.local` và điền đủ 3 biến:

     | Biến | Giá trị cần điền |
     | --- | --- |
     | `VITE_SUPABASE_URL` | Project URL của Supabase (ví dụ `https://abcxyz.supabase.co`) |
     | `VITE_SUPABASE_ANON_KEY` | Khóa Publishable (`sb_publishable_...`) hoặc anon public |
     | `VITE_ALLOWED_EMAIL` | Đúng Gmail đã khai báo trong `schema.sql` |

2. **Tạm bật cho phép đăng ký để tạo tài khoản đầu tiên**:
   - Vào **Supabase → Authentication → Sign In / Providers** → mục **User Signups**.
   - Bật **Allow new users to sign up** sang **ON** → bấm **Save**.
3. **Chạy ứng dụng ở máy và đăng nhập lần đầu**:
   - Trong terminal tại thư mục dự án, chạy `npm ci` (nếu chưa cài thư viện) rồi chạy `npm run dev`.
   - Mở trình duyệt tới [http://localhost:5173/](http://localhost:5173/), bấm **Đăng nhập bằng Google** và chọn Gmail của bạn.
   - Quay lại **Supabase → Authentication → Users** (bấm làm mới nếu chưa thấy) và xác nhận tài khoản Gmail của bạn đã xuất hiện.
4. **Đóng đăng ký người dùng mới**:
   - Vào lại **Supabase → Authentication → Sign In / Providers → User Signups**, tắt **Allow new users to sign up** sang **OFF** → bấm **Save**.
   - Kiểm tra **Authentication → Users** để bảo đảm Gmail của bạn là tài khoản duy nhất trong project. Nếu thấy tài khoản lạ, kiểm tra dữ liệu liên quan trước khi xóa vì xóa user sẽ kéo theo dữ liệu của user đó.
5. **Kiểm tra phân quyền trước khi đưa lên mạng**:
   - Đăng xuất trong app và đăng nhập lại bằng Gmail của bạn để chắc chắn đăng nhập vẫn hoạt động sau khi đã tắt đăng ký mới.
   - Mở cửa sổ ẩn danh (`Ctrl + Shift + N`), truy cập `http://localhost:5173/` và thử với một Gmail khác để xác nhận tài khoản lạ bị từ chối.

Google Client Secret chỉ lưu trong cấu hình Google provider của Supabase; khóa `service_role` / `Secret key` chỉ dùng phía máy chủ. Các biến `VITE_*` sẽ được nhúng vào mã frontend khi build. [Cài đặt đăng ký Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration)

---

## 4. Chuyển dữ liệu dùng thử đang có (tùy chọn)

Nếu bạn đã nhập dữ liệu thật ở chế độ **Dữ liệu mẫu** trên trình duyệt (localStorage), hãy chuyển lên Supabase trước khi dùng bản online; nếu chưa có dữ liệu mẫu cần giữ, bỏ qua mục này sang Mục 5.

1. Mở đúng địa chỉ [http://localhost:5173/](http://localhost:5173/) bằng **chính trình duyệt và hồ sơ** đang lưu dữ liệu mẫu (`localhost`, `127.0.0.1` và các cổng khác nhau có bộ nhớ trình duyệt tách biệt). Chưa xóa lịch sử/cache trình duyệt trước khi đối chiếu xong.
2. Bảo đảm đã chạy [supabase/import-local-ledger.sql](supabase/import-local-ledger.sql) trong **Supabase → SQL Editor** sau khi tạo đủ các bảng ở Mục 1.
3. Điền đủ `.env.local` theo Mục 3 rồi khởi động lại Vite (nhấn `Ctrl + C` để dừng bản cũ, sau đó chạy `npm run dev -- --port 5173 --strictPort` để bảo đảm chạy đúng cổng `5173`).
4. Tải lại [http://localhost:5173/](http://localhost:5173/) và đăng nhập bằng Gmail được cấp quyền.
5. Trên thanh menu của ứng dụng, vào **Cài đặt** → kéo đến mục **Chuyển dữ liệu từ bản dùng thử** → bấm **Chuyển vào Supabase** và đợi thông báo `Đã chuyển dữ liệu vào Supabase.` (hệ thống sao chép giao dịch, ghi chú ngày, ghi chú tuần và hạn mức, đồng thời giữ nguyên bản lưu local để bạn đối chiếu).
6. Mở **Lịch giao dịch**, **Tổng quan** và **Giao dịch** kiểm tra lại số tháng, ghi chú và hạn mức. *(Nếu nút chuyển không hiện, kiểm tra lại đúng URL/hồ sơ trình duyệt cũ và xác nhận bạn đã đăng nhập Supabase thành công.)*

---

## 5. Đẩy code lên GitHub và Deploy lên Cloudflare Pages

1. **Kiểm tra build và vệ sinh repository trước khi commit**:
   - Chạy kiểm thử và build thử trên máy:
     ```powershell
     npm test
     npm run build
     ```
   - Đảm bảo tệp `.env.local`, khóa bí mật và tệp Excel cá nhân (`*.xlsx`) không nằm trong danh sách commit (kiểm tra [.gitignore](.gitignore)). Giữ [.env.example](.env.example) ở dạng mẫu trống key.
2. **Tạo repository mới trên GitHub và push code**:
   - Nếu chưa có tài khoản GitHub: truy cập [https://github.com/signup](https://github.com/signup) để đăng ký miễn phí, sau đó đăng nhập.
   - Mở [https://github.com/new](https://github.com/new) để tạo repo mới:
     - **Repository name**: ví dụ `tientui`
     - Chọn **Private** (khuyên dùng cho dự án cá nhân) hoặc **Public**
     - Không tích *Add a README file* / `.gitignore` vì dự án đã có sẵn → bấm **Create repository**.
   - Mở PowerShell tại thư mục dự án, nếu thư mục chưa khởi tạo Git thì chạy:
     ```powershell
     git init
     git branch -M main
     git status
     git add .
     git commit -m "Initial TIENTUI"
     git remote add origin https://github.com/<TEN_TAI_KHOAN_GITHUB>/tientui.git
     git push -u origin main
     ```
     *(Nếu đã khởi tạo Git từ trước, chỉ cần chạy `git status` kiểm tra tệp thay đổi, rồi `git add .`, `git commit -m "..."`, `git push`.)*
3. **Tạo tài khoản Cloudflare và kết nối Pages với GitHub**:
   - Nếu chưa có tài khoản Cloudflare: truy cập [https://dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) để tạo tài khoản miễn phí và xác nhận email.
   - Đăng nhập tại [https://dash.cloudflare.com/](https://dash.cloudflare.com/).
   - Ở thanh điều hướng bên trái, vào **Compute (Workers & Pages)** → **Workers & Pages** (hoặc chọn trực tiếp **Workers & Pages**).
   - Bấm nút **Create** (hoặc **Create application**).
   - Chọn tab **Pages** (hoặc chọn **Looking to deploy Pages? Get started** / **Continue to Pages**) → bấm **Import an existing Git repository** (**Connect to Git**).
   - Bấm **Connect GitHub**, đăng nhập tài khoản GitHub khi hộp thoại phân quyền hiện lên → ở mục *Repository access*, khuyên chọn **Only select repositories** và chọn đúng repo `tientui` → bấm **Install & Authorize**.
   - Chọn repo `tientui` vừa cấp quyền → bấm **Begin setup**.
4. **Cấu hình thông số Build và Biến môi trường trên Cloudflare Pages**:
   - Tại màn hình *Set up builds and deployments*, điền chính xác:

     | Cài đặt | Giá trị |
     | --- | --- |
     | **Project name** | Ví dụ `tientui` (sẽ tạo URL dạng `https://tientui.pages.dev`) |
     | **Production branch** | `main` |
     | **Framework preset** | `Vite` (hoặc `None`) |
     | **Build command** | `npm run build` |
     | **Build output directory** | `dist` |
     | **Root directory** | Để mặc định `/` (thư mục chứa `package.json`) |

   - Mở mục **Environment variables (advanced)** ngay bên dưới (chọn môi trường **Production**), bấm **Add variable** và nhập đúng 3 biến giống trong `.env.local`:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
     - `VITE_ALLOWED_EMAIL`
     - *(Nếu muốn cố định phiên bản Node.js, có thể thêm `NODE_VERSION` = `22.16.0` hoặc dùng mặc định từ `22.12` trở lên. Lưu ý: nếu sau này chỉnh sửa biến trong **Settings → Variables and Secrets**, cần vào tab **Deployments → Retry deployment** để build lại với giá trị mới.)*
   - Bấm **Save and Deploy** và chờ 1–2 phút đến khi trạng thái báo thành công và hiển thị URL `https://<ten-project>.pages.dev`.
5. **Cập nhật URL chính thức vào Supabase (và Google Cloud)**:
   - Sao chép URL HTTPS thực tế của website vừa deploy (ví dụ `https://tientui.pages.dev/`).
   - Mở **Supabase → Authentication → URL Configuration**:
     - Đổi **Site URL** từ `http://localhost:5173/` thành `https://tientui.pages.dev/`
     - Trong **Redirect URLs**, bấm **Add URL** và thêm `https://tientui.pages.dev/` (có dấu `/` ở cuối; có thể giữ lại `http://localhost:5173/` nếu còn phát triển trên máy) → bấm **Save changes**.
   - *(Khuyên làm)* Mở **Google Cloud Console ([https://console.cloud.google.com/](https://console.cloud.google.com/)) → Google Auth Platform → Clients → `<tên OAuth client>`**: tại **Authorized JavaScript origins**, bấm **+ Add URI** và thêm `https://tientui.pages.dev` (không có dấu `/` cuối) → bấm **Save**. *(Lưu ý: **Authorized redirect URIs** vẫn giữ nguyên trỏ về Supabase `https://<PROJECT_REF>.supabase.co/auth/v1/callback`, không đổi sang URL `pages.dev`.)*

[Tích hợp Git trên Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Cài đặt build Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/)

---

## 6. Kiểm tra website sau khi deploy

1. **Kiểm tra màn hình đăng nhập**:
   - Mở trình duyệt ở chế độ riêng tư (`Ctrl + Shift + N`), truy cập URL `https://<ten-project>.pages.dev/` và xác nhận trang hiện màn hình **Đăng nhập** (không hiện *Dữ liệu mẫu*).
2. **Kiểm tra đăng nhập và dữ liệu thực tế**:
   - Bấm **Đăng nhập bằng Google**, chọn Gmail đã cấp quyền.
   - Kiểm tra dữ liệu đã chuyển (nếu làm Mục 4) có hiển thị đủ ở **Lịch giao dịch**, **Tổng quan**, **Giao dịch**, rồi thử tạo hoặc chỉnh sửa một giao dịch/ghi chú để kiểm tra lưu trữ hoạt động.
3. **Kiểm tra chặn tài khoản khác**:
   - Bấm **Đăng xuất**, thử đăng nhập bằng một Gmail khác và xác nhận bị từ chối.
   - Kiểm tra lại **Supabase → Authentication → Users** vẫn chỉ có đúng tài khoản Gmail của bạn.
4. **Xử lý nhanh nếu gặp lỗi**:
   - **Lỗi `redirect_uri_mismatch` phía Google**: kiểm tra **Authorized redirect URIs** trong Google Cloud Console (`Google Auth Platform → Clients`) phải khớp từng ký tự với **Callback URL** trong Supabase (`https://<PROJECT_REF>.supabase.co/auth/v1/callback`).
   - **Đăng nhập xong bị quay về local hoặc báo lỗi URL**: kiểm tra **Site URL** và **Redirect URLs** trong **Supabase → Authentication → URL Configuration** đã có chính xác `https://<ten-project>.pages.dev/`.
   - **Lỗi không tạo được tài khoản lần đầu (`signup_disabled`)**: kiểm tra **Allow new users to sign up** trong **Supabase → Authentication → Sign In / Providers** có đang bật cho lần đăng nhập đầu tiên hay không.
   - **Đăng nhập được nhưng sổ trống hoặc báo lỗi quyền**: đối chiếu Gmail trong `supabase/schema.sql` (`tientui_allowed_user`) phải trùng khớp với `VITE_ALLOWED_EMAIL` trên Cloudflare Pages, và kiểm tra `VITE_SUPABASE_URL` trỏ đúng project đã chạy SQL.

---

## 7. Quản lý gói miễn phí để tránh phát sinh chi phí

Nguyên tắc an toàn nhất: **không thêm thẻ thanh toán / Billing** vào bất kỳ dịch vụ nào trong 4 dịch vụ dưới đây. Khi không có thẻ liên kết, các dịch vụ sẽ chỉ dừng hoặc tạm khóa ở ngưỡng Free chứ không tự trừ tiền.

1. **Cloudflare Pages** ([https://dash.cloudflare.com/](https://dash.cloudflare.com/)):
   - Kiểm tra mục **Billing** ở menu tài khoản (góc trên/trái): bảo đảm chưa thêm thẻ thanh toán và đang dùng gói **Free**.
   - TIENTUI chỉ xuất ra file tĩnh (`dist/`), **không** dùng Pages Functions / Workers / R2 / Images nên không phát sinh cước ngoài luồng.
   - Tránh bấm nâng cấp lên **Workers Paid** hoặc **Pro**, và tránh bật các dịch vụ lưu trữ trả phí (R2, Stream, Images) nếu không dùng.
   - Gói Free cho phép **500 lượt build/tháng**; chỉ push code lên nhánh `main` khi thực sự cần cập nhật bản online.
2. **Supabase** ([https://supabase.com/dashboard](https://supabase.com/dashboard)):
   - Kiểm tra **Organization → Billing**: bảo đảm đang ở gói **Free – $0/month** và **không** gắn thẻ thanh toán.
   - Gói Free giới hạn **500 MB** dung lượng database (dữ liệu thu chi cá nhân dạng chữ/số rất nhẹ, thường chỉ tốn vài MB).
   - Lưu ý: project Free sẽ **tự tạm dừng (Pause)** nếu không có truy cập trong 7 ngày liên tiếp; khi gặp trạng thái tạm dừng chỉ cần vào Dashboard bấm **Restore project** (hoàn toàn miễn phí, không mất dữ liệu).
3. **Google Cloud** ([https://console.cloud.google.com/](https://console.cloud.google.com/)):
   - Kiểm tra menu trái **Billing**: bảo đảm project `TIENTUI` **không** liên kết với bất kỳ **Billing account** nào.
   - Tính năng **Google Auth Platform / OAuth Client ID** để đăng nhập Google là **miễn phí** và không yêu cầu thẻ thanh toán.
   - Tuyệt đối **không** tạo Billing account hay bật các API tính phí (Google Maps, Gemini API trả phí, Cloud Run...) trong project này.
4. **GitHub** ([https://github.com/](https://github.com/)):
   - Repository cá nhân (kể cả **Private**) đều **miễn phí** trên gói GitHub Free và không cần thẻ thanh toán.
   - Không cần thêm file `.github/workflows/` (GitHub Actions) vì Cloudflare Pages tự build trực tiếp khi bạn push code.
