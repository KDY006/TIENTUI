# Thiết kế TIENTUI

TIENTUI dùng phong cách tối giản ở chế độ Operate. Lịch mở đầu bằng tiêu đề và nút ghi giao dịch, tiếp theo là bộ chọn kỳ và một hàng tổng thu chi. Hàng tổng kiêm chú giải màu. Lưới lịch dùng hai vùng thu và chi trong mỗi ô ngày, với chỗ nhập trực tiếp ở cuối. Ngày thuộc tháng liền kề dùng nền nhạt để giữ đủ thứ tự Thứ Hai–Chủ Nhật. Cột cuối chứa ghi chú tuần, có thể sửa ngay trong hàng. Ghi chú ngày và nội dung giao dịch xuống dòng theo chiều rộng ô.

Nền nội dung trắng `#FFFFFF`, nền phụ xám ấm `#F8F9F7` và chữ than `#222521`. Màu giao dịch chỉ xuất hiện ở chấm phân loại, số tiền và biểu đồ. Khi người dùng rê chuột hoặc đưa focus vào một giao dịch, nền nhạt cùng tông giúp nhận rõ hàng có thể chỉnh sửa. Đường kẻ và khoảng trắng phân cách các vùng dữ liệu.

Dùng Inter cho tiêu đề, điều khiển và dữ liệu. Tiêu đề dùng 36px trên laptop và desktop. Số tiền dùng chữ số tabular và căn phải. Nút chính dùng nền than, nút phụ dùng viền mảnh. Điều hướng, trợ giúp và tài khoản nằm trên thanh đầu trang. Thanh này xếp thành hai hàng khi màn hình hẹp để lịch dùng trọn chiều ngang. Giao diện sáng và tối dùng cùng bố cục, với bảng màu tương phản riêng. Nút chuyển nền nằm cạnh đồng hồ giờ Việt Nam ở góc phải và lưu lựa chọn trên thiết bị. Logo đổi theo nền đang dùng.

Kiểm tra 1440 × 900 và 1024 × 768. Lịch giữ đủ bảy cột ngày và cột ghi chú tuần trên laptop và hỗ trợ cuộn ngang bên trong lưới trên màn hình nhỏ. Viền focus phải nhìn thấy được. Dialog giữ focus và trả về phần tử đã mở nó khi đóng.
