# Đánh giá & kế hoạch nâng cấp NoadDVo Geometry Studio

Cập nhật: 11/12/2026. Phần **Đã làm** đã có trong mã nguồn; phần **Kế hoạch** là việc tiếp theo,
xếp theo mức ưu tiên.

## 1. Kết quả đánh giá

### 1.1 Xuất TikZ (nghiêm trọng nhất)

| # | Vấn đề | Hậu quả |
|---|---|---|
| T1 | Ký hiệu góc vuông của đường cao viết bằng `calc` lồng 4 tầng (`$($($(D)!(F)!(E)$)!0.15cm!...`) | Không đọc/sửa tay được, rất dài |
| T2 | `$\text{60^\circ}$` cho số đo góc | **Lỗi biên dịch LaTeX** |
| T3 | Hai cung đánh dấu phân giác có bán kính khác nhau (0.40 / 0.55) | Sai quy ước: ngụ ý hai góc **không** bằng nhau |
| T4 | Ký hiệu góc vuông to dần theo thứ tự tạo (0.3 + 0.1·n) | Sai quy ước, mỗi hình một cỡ |
| T5 | Tọa độ gom bằng `\foreach` mà parser không hiểu `\foreach` | Sửa TikZ rồi Apply là **mất hết điểm** (hình ≥ 2 điểm) |
| T6 | Thiếu `\usetikzlibrary{calc}` trong snippet dù dùng cú pháp calc | Dán vào tài liệu là lỗi |
| T7 | Tia luôn cắt ở khung ±10 | Tia dài lố, không theo hình |
| T8 | Đường tròn tách 2 cung với `end angle=409.4`; `fill opacity=0` thừa | Code rác |
| T9 | Điểm trùng xuất 2 lần (P và P1 cùng tọa độ, cùng nhãn P) | Nhãn chồng nhau |
| T10 | Màu được `\definecolor` dù không dùng | Code rác |
| T11 | Nhãn luôn `above right`; canvas còn **bỏ qua** cài đặt vị trí nhãn | Nhãn đè lên cạnh; canvas ≠ TikZ |
| T12 | Đa giác tô mẫu dùng `p.geometry.x` (không tồn tại) | Khung tô mẫu là NaN |
| T13 | `\draw [[...]]` (ngoặc kép) ở elip; bán kính cung elip tính bằng `cm` | Lỗi / sai khi `scale ≠ 1` |
| T14 | Khoảng cách/diện tích dùng `above-right` (không phải khóa TikZ hợp lệ), chữ ngoài math mode | Lỗi biên dịch |
| T15 | Nhãn `\alpha` bị đổi thành `\backslash alpha` | Nhãn sai |

### 1.2 Chức năng

* 6/16 bộ test hỏng ngay từ đầu (sync, live-sync, round-trip do T5; toolbar; workspace).
* Nút **Image** trên thanh công cụ không làm gì (không có công cụ nào đăng ký → quay về Select).
* Theme đã chọn được lưu nhưng **không bao giờ đọc lại** khi mở app.
* Trong Settings có ô "Theme" (Dark Arctic/Dark/Light/System) không được áp dụng ở đâu.
* Test runner dừng ở lỗi đầu tiên nên không thấy hết lỗi.

### 1.3 Theme

* `tokens.css` dùng **cùng một bộ màu** cho mọi `data-theme`, và không chỗ nào gắn `data-theme`.
* Màu hard-code trong ~16 component theo kiểu `appTheme === "theme1" ? "#F17A3C" : "#18191E"`,
  nên thêm theme = sửa từng file. Chỉ có 2 theme.

## 2. Đã làm trong đợt này

**TikZ** — viết lại bộ sinh: `TikzFormatter`, `TikzGenerator`, `TikzMarks` (mới), `TikzLinear` (mới)
và các exporter Point, Segment, Line, Ray, Circle, Polygon, Angle, Arc, Distance, Area, Ellipse,
EllipticalArc, Hyperbola, Polynomial, Vector, Text, Region. Sửa toàn bộ T1–T15.
Quy ước mới: `docs/TIKZ_CONVENTIONS.md`. Đã biên dịch thử bằng pdflatex cả 4 chế độ và mọi file ví dụ.

**Parser** — `TikzPreprocessor.ts` (mới): mở `\foreach`, tính `calc`, tách đường gấp khúc, nhận lại
đường thẳng/tia/cung/nhãn điểm. Sửa lỗi chấm điểm `circle (1.5pt)` bị hiểu thành đường tròn.

**Nhãn** — `labelPlacement.ts` (mới) dùng chung cho canvas và TikZ; vị trí `auto` là mặc định cho
điểm mới. (File cũ giữ nguyên lựa chọn đã lưu; chọn "auto" trong Inspector để đặt tự động.)

**Theme** — 8 theme: Neo-Brutalism, Brutal Mint, Classic Light, Sepia Paper, Tactical Dark,
Blueprint, Chalkboard, High Contrast. Màu thành token CSS (`src/design/tokens.css`), hình dáng
brutal/soft tách riêng (`src/design/themes.ts`), menu chọn theme có ô màu xem trước, Settings dùng
chung danh sách, theme được nhớ khi mở lại. Canvas lấy màu theo theme trừ khi đã đặt màu riêng.

**Chức năng** — công cụ Image hoạt động (bấm lên canvas → chọn ảnh → đặt tại điểm bấm); test runner
chạy hết và báo mọi lỗi; cập nhật test lỗi thời; thêm 11 test quy ước toán (`tikzMath.test.ts`).
Kết quả: **17/17 suite qua**, `npm run build` thành công.

## 2b. Đợt 2 — bổ sung công cụ hình học

### Lỗi nghiêm trọng đã sửa

`recomputeConstructedPoint` có một khối xử lý "song song/vuông góc" chạy **vô điều kiện**, nên
mọi phép dựng đứng sau nó luôn trả về `null`: điểm quay, vị tự, đối xứng tâm, tịnh tiến, chân
đường cao, trung điểm cạnh của trung tuyến, đầu mút phân giác/trung trực, góc cho trước, điểm theo
khoảng cách **không cập nhật khi kéo hình**. Đã bọc khối đó trong điều kiện đúng và thêm test kéo
hình (`geometryKit.test.ts`).

### Đối chiếu bộ công cụ

| Nhóm | Đã có từ trước | Mới thêm / sửa đợt này |
|---|---|---|
| Điểm | Điểm, trung điểm, giao điểm, điểm trên đối tượng | — |
| Đường | Đường thẳng, đoạn, tia, vectơ, song song, vuông góc, trung trực, phân giác | **Tiếp tuyến** từ một điểm tới đường tròn (2 tiếp tuyến + tiếp điểm; điểm trên đường tròn → tiếp tuyến tại điểm) |
| Tam giác (nhóm mới) | Đường tròn ngoại/nội tiếp; trung tuyến, đường cao (có code nhưng **không có nút**) | Đưa trung tuyến, đường cao lên thanh công cụ; **trọng tâm G, trực tâm H, tâm ngoại tiếp O** |
| Đường tròn & đa giác | Đa giác, đường tròn (tâm + điểm), cung 3 điểm, cung elip | **Đa giác đều** n cạnh trên cạnh AB, **đường tròn biết bán kính**, **compa** (bán kính = AB, đi theo A, B), **nửa đường tròn**, **hình quạt** |
| Phép biến hình | Đối xứng trục, đối xứng tâm, quay, vị tự — **chỉ cho một điểm**; tịnh tiến có code nhưng chưa đăng ký | Biến hình **cả hình**: điểm, đoạn, đường thẳng, tia, vectơ, đa giác, đường tròn, cung. Ảnh động, đặt tên A′, B′, A′B′. Đã đăng ký và đưa **tịnh tiến** lên thanh công cụ. Góc quay / tỉ số vị tự có thể là tên thanh trượt |

Tất cả kết quả đều dựng từ điểm phụ thuộc, nên kéo hình gốc thì hình dựng đi theo.
TikZ: trọng tâm xuất `($(A)!2/3!($(B)!0.5!(C)$)$)`; ảnh qua phép quay `($(C)!1!6:(A)$)`.

Các file cũ `ReflectLineTool.ts`, `ReflectPointTool.ts`, `RotatePointTool.ts`, `DilatePointTool.ts`,
`TranslateVectorTool.ts` không còn được dùng (đã thay bằng `TransformTool.ts`) — có thể xóa.

## 3. Kế hoạch tiếp theo

### Giai đoạn 1b — Công cụ hình học còn thiếu

1. **Quỹ tích** (`locus` đã có trong kiểu dữ liệu): điểm M phụ thuộc điểm P chạy trên đường → vẽ vết.
2. **Đo đạc**: chu vi, độ dài cung, số đo cung, hệ số góc, tọa độ điểm, phương trình đường thẳng /
   đường tròn hiển thị trên hình.
3. **Đánh dấu bằng nhau do người dùng chọn**: đoạn bằng nhau (1–3 vạch), góc bằng nhau (1–3 cung).
4. Tiếp tuyến chung của hai đường tròn; trục đẳng phương; phép nghịch đảo.
5. Hình quạt / viên phân có tô màu một lệnh; dây cung; tam giác vuông, cân, đều dựng nhanh.
6. Thay `window.prompt` (góc, tỉ số, số cạnh, bán kính) bằng hộp nhập trong ứng dụng có xem trước.
7. **Biên bản dựng hình** (construction protocol): danh sách bước dựng, phát lại từng bước khi giảng.

### Giai đoạn 1 — Hoàn thiện TikZ (ưu tiên cao)

1. **Miền tô cong** (`region` biên cong) đang xuất `plot coordinates {…}` hàng trăm điểm. Ghép lại
   từ các cung/đoạn biên thật (`arc`, `--`) để code ngắn và chính xác.
2. **Góc bằng nhau do người dùng đánh dấu**: thêm thuộc tính "nhóm bằng nhau" cho đối tượng Góc và
   Đoạn, xuất 1/2/3 cung hoặc vạch theo nhóm (hiện chỉ có cho trung tuyến/phân giác/trung trực).
3. **Tùy chọn tkz-euclide** (`preferTkzEuclide` đã có trong options nhưng chưa dùng): chế độ xuất
   `\tkzDefPoint`, `\tkzDrawSegments`, `\tkzMarkRightAngle`… cho giáo viên quen gói này.
4. Đường tròn ngoại tiếp/nội tiếp: xuất tâm như điểm dựng có tên thay cho tọa độ số.
5. Chế độ **academic = đen trắng** (in sách), **colorful** giữ màu — hiện hai chế độ giống nhau.
6. Thêm bước CI biên dịch LaTeX (`pdflatex`) cho một bộ hình mẫu, để lỗi biên dịch không lọt lại.

### Giai đoạn 2 — Chức năng

1. Apply TikZ giữ được **phép dựng** (hiện điểm dựng đọc lại thành điểm tự do đúng vị trí).
2. Cây đối tượng liệt kê Circle/AB/Triangle hai lần (nhóm theo loại và nhóm Construction) — dễ
   tưởng là đối tượng trùng; nên cho Construction là bộ lọc thay vì nhóm thứ hai.
3. Thêm lệnh "Đặt nhãn tự động cho tất cả điểm" cho file cũ.
4. Tách các file quá lớn: `TrimTool.ts` (49 KB), `BoundaryFillEngine.ts` (42 KB),
   `ConstructionAlgorithms.ts` (26 KB) thành module nhỏ có test riêng.
5. Bổ sung test tương tác bằng puppeteer (đã có trong devDependencies) cho các công cụ vẽ chính.

### Giai đoạn 3 — Giao diện

1. Thay nốt các lớp `arctic-ice` cũ bằng token `primary`/`active` (TikzPanel, StatusBar…).
2. Kiểm tra độ tương phản WCAG cho từng theme (chữ phụ trên nền active ở High Contrast).
3. Gỡ kiểu `ThemeMode` cũ trong `uiStore` khi không còn test phụ thuộc.
4. Panel TikZ: nút COPY bị nút thu gọn che một phần ở màn hình 1440px.

### Giai đoạn 4 — Dọn dự án

* Xóa file rác ở thư mục gốc: `CHUCNANG.aux/.log/.out/.toc/.synctex.gz`, `scratch.js`, `script.cjs`,
  `check-error.mjs`, `linearTrims.ts` (rỗng), `vite-dev.err/.log`, `implementation_plan.md` (94 byte).
  (`.gitignore` đã được bổ sung các đuôi này.)
* Cập nhật `TIKZ_SPEC.md` theo `TIKZ_CONVENTIONS.md`, hoặc gộp hai file.
