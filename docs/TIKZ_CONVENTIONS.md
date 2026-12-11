# Quy ước xuất TikZ (bản 2)

Tài liệu này **thay thế** các quy định trái ngược trong `TIKZ_SPEC.md` (gom tọa độ bằng `\foreach`,
nhãn `\node[above right]` cố định, ký hiệu góc vuông bằng `calc` lồng nhau, tia cắt ở khung ±10…).
Mọi quy tắc dưới đây đều có test trong `src/tests/tikz/tikzMath.test.ts`.

## 1. Khung tài liệu

```latex
% Preamble: \usetikzlibrary{calc,angles,quotes}
\definecolor{ndvColorD03030}{HTML}{D03030}     % chỉ màu thực sự được dùng

\begin{tikzpicture}[line join=round, line cap=round, thick]
```

* Thư viện được **tự tính** theo code sinh ra (`calc`, `angles`, `quotes`, `arrows.meta`,
  `patterns.meta`, `decorations.markings`). Không in thư viện thừa, không in danh sách rỗng.
* Nét phổ biến nhất trong hình thành nét mặc định của cả hình (`thick`), các đường không ghi lại.
* Độ dày dùng tên chuẩn: `ultra thin … thin, semithick, thick, very thick …`.
* Độ mờ ≥ 0.9 bị bỏ (mắt không phân biệt), `fill opacity=0` không bao giờ xuất hiện.
* Màu chỉ được `\definecolor` khi thật sự in ra; màu đen mặc định không khai báo.

## 2. Tọa độ

* Mỗi điểm **một dòng** `\coordinate (A) at (0,3);` — dễ đọc, dễ sửa tay, parser đọc lại được.
* Điểm dựng giữ nguyên **ý nghĩa hình học** (có kiểm tra số học, sai lệch thì quay về số):

| Phép dựng | TikZ |
|---|---|
| Trung điểm | `($(A)!0.5!(B)$)` |
| Hình chiếu vuông góc của A lên BC | `($(B)!(A)!(C)$)` |
| Đối xứng tâm O | `($(O)!-1!(A)$)` |
| Đối xứng trục BC | `($(A)!2!($(B)!(A)!(C)$)$)` |
| Quay A quanh O góc α | `($(O)!1!α:(A)$)` (góc đọc từ vị trí thật, không thể bị lật dấu) |
| Vị tự tâm O tỉ số k | `($(O)!k!(A)$)` |
| Tịnh tiến theo vectơ PQ | `($(A)+(Q)-(P)$)` |

* Tọa độ được sắp theo **thứ tự phụ thuộc** (điểm dựng luôn đứng sau các điểm nó dùng).
* Điểm trùng tọa độ chỉ xuất một lần. Điểm ẩn mà đối tượng hiện dùng tới có tên `h1, h2…`,
  điểm ẩn không ai dùng bị lược bỏ.
* Tên: `A'` → `Ap`, `A_1` → `A1`; nhãn vẫn in đúng `$A'$`, `$A_1$`.

## 3. Đường

* Đoạn thẳng cùng kiểu nét được nối thành đường gấp khúc `(A) -- (B) -- (C)`; tối đa ~6 điểm/dòng.
* **Chỉ đa giác** dùng `-- cycle`. (Ba đoạn AB, BC, CA vẫn là ba đoạn khi đọc ngược.)
* Đoạn nằm trên cạnh đa giác cùng kiểu nét không bị vẽ lại.
* Đường thẳng / tia kéo dài **vừa qua khung hình** (không phải khung cố định ±10):
  `\draw ($(B)!-0.42!(D)$) -- ($(B)!1.8!(D)$);`, tia `\draw (C) -- ($(C)!1.3!(Cp)$);`
* Đường tròn `\draw (O) circle (r);`, cung không bao giờ có `end angle` > 360.
* Bán kính elip / cung elip **không có đơn vị** (co giãn theo `scale`).

## 4. Ký hiệu hình học

| Ký hiệu | TikZ |
|---|---|
| Góc vuông | `\pic[draw, angle radius=2.5mm] {right angle=A--H--B};` |
| Cung góc | `\pic[draw, angle radius=4mm] {angle=B--A--C};` (luôn là góc trong < 180°) |
| Số đo góc | `\pic[draw, angle radius=6mm, "$60^\circ$", angle eccentricity=1.6] {angle=B--A--C};` |
| Hai góc bằng nhau | **cùng bán kính, cùng số cung** (1, 2, 3 cung cho các cặp khác nhau) |
| Đoạn bằng nhau | `\path[tick1] (B) -- (M);` với `tick1`, `tick2`, `tick3` khai báo một lần |

* Kích thước ký hiệu tính bằng `mm` để không phình ra khi `scale`.
* Góc vuông có tên được thêm nhãn, không kèm cung; không bao giờ in `\text{90^\circ}`
  (lỗi biên dịch cũ).

## 5. Điểm và nhãn

```latex
\foreach \p/\g in {A/90,B/195,C/300}
  \fill (\p) circle (1.5pt) +(\g:3mm) node{$\p$};
\filldraw[fill=white] (Cp) circle (1.5pt);
\path (Cp) +(165:3mm) node{$C'$};
```

* Điểm rỗng trên canvas → `\filldraw[fill=white]`, điểm đặc → `\fill`.
* Vị trí nhãn mặc định là **auto**: nhãn đặt vào khoảng trống lớn nhất giữa các đường đi qua
  điểm (làm tròn 15°). Canvas và TikZ dùng chung hàm `resolveLabelAngle`, nên luôn khớp nhau.
* Vị trí chọn tay (above, below left…) đổi thành góc 90°, 225°…

## 6. Tô màu

* Tô gạch, gạch chéo, chấm, sao dùng `patterns.meta` — **một dòng**:
  `\path[pattern={Lines[angle=45, distance=0.25cm, line width=0.4pt]}] (A) -- (B) -- (C) -- cycle;`
* Ô vuông / tam giác (không có mẫu chuẩn) mới dùng `\clip` + `\foreach`.

## 7. Đọc ngược (TikZ → hình)

`src/core/tikz/parser/TikzPreprocessor.ts` chuẩn hóa mã trước khi phân tích:
mở `\foreach`, thay `\pgfmathsetmacro`, tính mọi biểu thức `calc` ở bảng trên, tách đường gấp
khúc thành từng đoạn, nhận lại đường thẳng/tia từ đầu mút số, nhận lại nhãn điểm
`+(góc:3mm) node{...}`. Chấm điểm `circle (1.5pt)` không bị hiểu nhầm thành đường tròn.
