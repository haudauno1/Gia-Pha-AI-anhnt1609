# Gia Phả Dòng Tộc Online

Ứng dụng **Gia Phả Dòng Tộc Online** (React + TypeScript + Node.js/SQLite + Real-time SSE) chạy mượt trên cả điện thoại và máy tính, kết hợp thẩm mỹ gia phả truyền thống (cuốn thư Song Long, nền giấy cổ, phân tầng Đời) với trải nghiệm số hóa hiện đại.

## Tính năng chính

- **Phả đồ tương tác đa thế hệ**: Phóng to/thu nhỏ (chuột & cảm ứng 2 ngón), kéo thả, mở hết / thu gọn theo nhánh (`-N`/`+N`), sơ đồ thu nhỏ (minimap), vạch phân tầng `Đời 1 – Đời N`.
- **Bộ lọc thông minh & Tìm kiếm tức thì**: Lọc `Xuất đinh`, `Vợ / Dâu`, `Con gái`, lọc theo khoảng Đời, Chi nhánh, Liệt sỹ, Chưa xác minh; tìm kiếm theo tên/tên húy/mã ID và tự động cuộn tới vị trí trên cây.
- **Lịch Giỗ Âm Lịch & Thanh Nhắc Giỗ Tự Động**: Quy đổi chuẩn lịch Âm – Dương Việt Nam (UTC+7), thanh đếm ngược các ngày giỗ sắp tới ngay dưới thanh tiêu đề và sổ lịch giỗ cả năm từ Tháng Giêng đến Tháng Chạp.
- **Tra Cứu Danh Xưng Vai Vế 2 Chiều**: Chọn 2 thành viên bất kỳ, tự động phân tích vai vế theo Đời, Chi nhánh, Vai trên/dưới (Bác vs Chú, Thím, Anh/Em họ, Dâu/Rể...) kèm **Chuỗi phả hệ** qua tổ chung.
- **Tra Cứu Tránh Phạm Húy**: Kiểm tra tên dự định đặt cho con cháu đối chiếu với Tên húy/Hiệu và tên các bậc tiền bối (phân biệt trực hệ & bàng hệ).
- **Hồ Sơ Thành Viên & Kho Ảnh Tư Liệu**: Ảnh đại diện, kho ảnh kỷ niệm (upload ảnh thật lưu trên máy chủ), ký ức & tiểu sử, xác nhận thông tin (`Đồng ý & xác nhận là đúng`), liên kết nhanh Bố/Mẹ/Vợ/Chồng/Con/Anh chị em.
- **Phân Quyền 3 Cấp & Hàng Chờ Duyệt FIFO**:
  - **Khách xem**: Xem cây, lọc, tra cứu, xem lịch giỗ, thống kê.
  - **Thành viên** (mật khẩu demo mặc định: `thanhvien123`): Gửi đề xuất sửa/thêm con/thêm vợ chồng vào hàng chờ duyệt FIFO, xác nhận hồ sơ, tải ảnh tư liệu.
  - **Quản trị viên — Admin** (mật khẩu demo mặc định: `admin123`): Duyệt đề xuất theo thứ tự FIFO, thêm/sửa trực tiếp & nối nhánh, xuất/nhập **CSV / JSON**, đổi tên dòng họ, câu đối và mật khẩu.
- **Thống Kê & Vinh Danh Liệt Sỹ**: KPI tổng quan, bảng vinh danh Liệt sỹ dòng họ và thống kê phân bổ từng đời.
- **Xuất Ảnh Phả Đồ Khổ Lớn & In Ấn**: Xuất ảnh PNG độ phân giải cao (2x–4x), Vector SVG cho nhà in và in/xuất PDF danh sách gia phả A4.
- **Đồng Bộ Thời Gian Thực (Real-time SSE)**: Mọi cập nhật hoặc duyệt đề xuất tự động đồng bộ ngay tới tất cả thiết bị đang mở.

## Cách chạy trên máy cục bộ

Yêu cầu: **Node.js >= 22.13** (sử dụng sẵn `node:sqlite`, không cần cài C++ Build Tools).

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy chế độ phát triển (Backend :3001 + Frontend Vite :5173)
npm run dev

# Hoặc build bản sản xuất và chạy 1 cổng duy nhất (:3001)
npm run build
npm run start
```

Mở trình duyệt tại:
- Chế độ `dev`: `http://localhost:5173`
- Chế độ `start` (production): `http://localhost:3001`

## Cấu trúc thư mục

- `shared/` — Kiểu dữ liệu dùng chung và thuật toán cốt lõi (`lunar.ts`, `kinship.ts`, `taboo.ts`, `stats.ts`).
- `server/` — Máy chủ Express + SQLite (`node:sqlite`), Multer upload ảnh, phân quyền HMAC và SSE Real-time hub.
- `src/` — Giao diện React + TypeScript + Tailwind CSS v4.
- `data/` — Tự động tạo khi chạy, lưu cơ sở dữ liệu `giapha.sqlite` và thư mục ảnh `uploads/`.

## Triển khai nhanh bằng Docker

```bash
docker build -t gia-pha-online .
docker run -d -p 3001:3001 -v giapha_data:/app/data --name gia-pha gia-pha-online
```
