# NoadDVo Geometry Studio

Phần mềm vẽ hình học trên web, xuất mã TikZ chuẩn toán học.

## Tính năng chính

- Vẽ hình phẳng: điểm, đoạn, đường thẳng, tia, vectơ, đường tròn, cung, elip, góc, đa giác, các đường đặc biệt trong tam giác…
- Hình không gian (cạnh khuất nét đứt) và đồ thị hàm số.
- Thư viện hình mẫu: hình phẳng, hình không gian, đồ thị.
- Thanh lệnh: `A(1; √3)`, `M chia AB 1:2`, `tam giác đều 4`, `chóp tứ giác đều 4 3`, `y = x^2 - 2x - 1`.
- Tọa độ chính xác (√, phân số), mũi tên hai đầu, chữ nằm trên đường (`node[sloped]`).
- Xuất TikZ (đầy đủ, đen trắng, tối giản), tkz-euclide, PNG, in A4, JSON.
- Sửa mã TikZ rồi áp dụng ngược vào hình.
- Dùng được trên máy tính, iPad và điện thoại (chụm hai ngón để phóng to, kéo hai ngón để di chuyển).
- Chỉnh độ đậm lưới, có chế độ trình chiếu lên TV.

## Chạy trên máy

```bash
npm install
npm run dev        # mở http://localhost:5173
```

## Kiểm tra

```bash
npm run test:unit   # kiểm thử tự động
npm run test:latex  # biên dịch các hình bằng pdflatex (cần TeX Live)
npm run build       # bản build trong thư mục dist/
```
