# Hướng dẫn đưa Gia Phả Dòng Tộc lên Google AI Studio & Web Demo

Dự án đã được tối ưu sẵn để chạy mượt trên **Google AI Studio (Build)**, **Google Cloud Run** và cả **Static Web Hosting** (tự động chuyển sang chế độ Demo trình duyệt nếu không có máy chủ backend).

---

## Cách 1 (Khuyên dùng): Đưa lên Google AI Studio Build qua GitHub

Đây là cách tạo **Demo chính thức của Google AI Studio** với đường dẫn chia sẻ (`.ai.studio` / Remix) và nút **Deploy to Cloud Run** 1-click:

### Bước 1: Đẩy mã nguồn lên GitHub
1. Tạo 1 repository mới trên [github.com/new](https://github.com/new) (VD: `gia-pha-ai-studio`).
2. Chạy lệnh trong thư mục `d:\Projects\Gia Pha`:
   ```powershell
   git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/gia-pha-ai-studio.git
   git branch -M main
   git push -u origin main
   ```

### Bước 2: Import vào Google AI Studio Build
1. Truy cập **[aistudio.google.com](https://aistudio.google.com)** → chọn chế độ **Build** (Apps).
2. Nhấn biểu tượng **`+` (Add files)** ở khung nhập lệnh → chọn **Import from GitHub** → chọn repo `gia-pha-ai-studio`.
3. Google AI Studio sẽ tự động cài đặt `package.json`, tự cấp biến môi trường **`GEMINI_API_KEY`** an toàn ở backend, chạy ứng dụng và hiển thị giao diện xem trước trực tiếp!
4. Để chia sẻ cho mọi người dùng thử trên web:
   - Nhấn nút **Share** để tạo link demo/remix AI Studio, **hoặc**
   - Nhấn nút **Deploy to Cloud Run** ngay góc trên phải của AI Studio để xuất bản ra đường dẫn HTTPS công khai (`*.run.app`) cho cả dòng họ mở trên điện thoại.

---

## Cách 2: Deploy trực tiếp lên Google Cloud Run từ máy (không cần qua GitHub)

Nếu bạn đã cài [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install):

```powershell
gcloud auth login
gcloud config set project <MA_DU_AN_GCP_CUA_BAN>

gcloud run deploy gia-pha-dong-toc `
  --source . `
  --region asia-southeast1 `
  --allow-unauthenticated `
  --set-env-vars "GEMINI_API_KEY=<KHOA_AI_STUDIO_CUA_BAN>,MEMBER_PASSWORD=thanhvien123,ADMIN_PASSWORD=admin123"
```

> Lưu ý: Cloud Run mặc định dùng ổ đĩa tạm cho SQLite — để lưu dữ liệu lâu dài cho dòng họ sử dụng thật, bạn có thể xuất sao lưu `.JSON` định kỳ trong mục **Quản trị → Xuất/Nhập**, hoặc gắn Cloud Storage Volume mount vào `DATA_DIR=/mnt/data`.

---

## Cách 3: Triển khai bản Static Web Demo miễn phí (Vercel / Netlify / GitHub Pages)

Dự án đã tích hợp sẵn **Zero-Backend Fallback (`localDemoAdapter`)**:
- Khi bạn deploy thư mục `dist/` (từ `npm run build`) lên Vercel, Netlify hoặc GitHub Pages mà không có máy chủ Node.js:
  - Ứng dụng tự động chuyển sang chế độ **Demo Web (Local)** dùng `localStorage` + đồng bộ đa tab `BroadcastChannel`.
  - Mọi tính năng Phả đồ, Lịch giỗ, Xưng hô, Phạm húy, Thống kê, Duyệt FIFO, In ấn đều chạy 100% mượt mà.
  - Tính năng **Trợ lý AI (Gemini)** vẫn chạy trực tiếp khi người xem dán API Key miễn phí từ [aistudio.google.com/apikey](https://aistudio.google.com/apikey) vào ô cấu hình trong hộp thoại **Trợ lý AI** (chỉ lưu tạm trong `sessionStorage` của tab).

---

## Cách kiểm thử Gemini AI ngay trên máy cục bộ

1. Lấy khóa API miễn phí tại **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)**.
2. Cách A (nhanh nhất): Mở **http://localhost:3001** → nhấn nút **Trợ lý AI** → nhấn **Gắn Gemini API Key** → dán khóa `AIza...` và trải nghiệm ngay cả 4 tính năng AI!
3. Cách B (chạy bằng biến môi trường):
   ```powershell
   $env:GEMINI_API_KEY="AIza..."
   npm.cmd run start
   ```
