/**
 * "Mẫu lệnh": ready-made LaTeX blocks for the question editor.
 * § marks where the cursor goes (selected text is put there).
 */
export type Snippet = {
  readonly label: string;
  readonly hint: string;
  readonly source: string;
  /** Starts on its own line (lists, tables, align…). */
  readonly block?: boolean;
};

export type SnippetGroup = { readonly title: string; readonly items: readonly Snippet[] };

const list = (columns: number, count: number) => {
  const items = Array.from({ length: count }, (_, k) => `\t\\item ${k === 0 ? "§" : ""}`).join("\n");
  const body = `\\begin{enumerate}[a)]\n${items}\n\\end{enumerate}`;
  return columns > 1 ? `\\begin{multicols}{${columns}}\n${body}\n\\end{multicols}` : body;
};

export const SNIPPET_GROUPS: readonly SnippetGroup[] = [
  {
    title: "Danh sách ý",
    items: [
      { block: true, hint: "Các ý a), b), c), d) xếp dọc", label: "Ý a) b) c) d)", source: list(1, 4) },
      { block: true, hint: "Ý ngắn, 2 ý trên một hàng", label: "Ý a) b) — 2 cột", source: list(2, 4) },
      { block: true, hint: "Ý rất ngắn, 4 ý trên một hàng", label: "Ý a) b) c) d) — 4 cột", source: list(4, 4) },
      { block: true, hint: "Đánh số 1), 2), 3)", label: "Danh sách 1) 2) 3)", source: "\\begin{enumerate}[1)]\n\t\\item §\n\t\\item \n\t\\item \n\\end{enumerate}" },
      { block: true, hint: "Gạch đầu dòng", label: "Gạch đầu dòng •", source: "\\begin{itemize}\n\t\\item §\n\t\\item \n\\end{itemize}" },
      { block: true, hint: "Lời giải chia theo từng ý a), b)", label: "Lời giải theo ý", source: "\\loigiai{\n\t\\begin{enumerate}[a)]\n\t\t\\item §\n\t\t\\item \n\t\\end{enumerate}\n}" },
    ],
  },
  {
    title: "Lời giải, biến đổi",
    items: [
      { block: true, hint: "Các dấu = thẳng cột (align*)", label: "Biến đổi thẳng dấu =", source: "\\begin{align*}\n\tA &= §\\\\\n\t&= \\\\\n\t&= \n\\end{align*}" },
      { block: true, hint: "Giải phương trình: các dòng ⇔ thẳng hàng", label: "Chuỗi tương đương ⇔", source: "\\begin{align*}\n\t& §\\\\\n\t\\Leftrightarrow\\ & \\\\\n\t\\Leftrightarrow\\ & \n\\end{align*}" },
      { block: true, hint: "Các dòng ⇒ thẳng hàng", label: "Suy ra ⇒", source: "\\begin{align*}\n\t& §\\\\\n\t\\Rightarrow\\ & \\\\\n\t\\Rightarrow\\ & \n\\end{align*}" },
      { hint: "Hệ phương trình, ngoặc nhọn — \\heva{…}", label: "Hệ { (\\heva)", source: "$\\heva{§ \\\\ }$" },
      { hint: "Hoặc, ngoặc vuông — \\hoac{…}", label: "Hoặc [ (\\hoac)", source: "$\\hoac{x = § \\\\ x = }$" },
      { hint: "Ghi điều kiện xác định", label: "Điều kiện: …", source: "Điều kiện: $§$." },
      { hint: "Câu kết luận", label: "Vậy …", source: "Vậy §." },
    ],
  },
  {
    title: "Bảng",
    items: [
      {
        block: true,
        hint: "x, f'(x), f(x) với mũi tên ↗ ↘",
        label: "Bảng biến thiên (đơn giản)",
        source:
          "\\begin{center}\n\\begin{tabular}{|c|ccccc|}\n\\hline\n$x$ & $-\\infty$ & & $§$ & & $+\\infty$ \\\\\n\\hline\n$f'(x)$ & & $+$ & $0$ & $-$ & \\\\\n\\hline\n$f(x)$ & & $\\nearrow$ & & $\\searrow$ & \\\\\n\\hline\n\\end{tabular}\n\\end{center}",
      },
      {
        block: true,
        hint: "Dấu + / − của biểu thức theo x",
        label: "Bảng xét dấu",
        source: "\\begin{center}\n\\begin{tabular}{|c|ccccc|}\n\\hline\n$x$ & $-\\infty$ & & $§$ & & $+\\infty$ \\\\\n\\hline\n$f(x)$ & & $-$ & $0$ & $+$ & \\\\\n\\hline\n\\end{tabular}\n\\end{center}",
      },
      {
        block: true,
        hint: "Giá trị – tần số (thống kê)",
        label: "Bảng số liệu",
        source: "\\begin{center}\n\\begin{tabular}{|c|c|c|c|c|}\n\\hline\nGiá trị & §& & & \\\\\n\\hline\nTần số & & & & \\\\\n\\hline\n\\end{tabular}\n\\end{center}",
      },
      { block: true, hint: "Bảng có kẻ ô, 3 cột", label: "Bảng kẻ ô 3 × 3", source: "\\begin{center}\n\\begin{tabular}{|c|c|c|}\n\\hline\n§ & & \\\\\n\\hline\n & & \\\\\n\\hline\n & & \\\\\n\\hline\n\\end{tabular}\n\\end{center}" },
    ],
  },
  {
    title: "Phân tích ra thừa số nguyên tố",
    items: [
      {
        block: true,
        hint: "Tự điền: mỗi dòng “số & ước nguyên tố \\\\”, ô có thể để trống cho học sinh",
        label: "Sơ đồ cột (tự điền)",
        source: "\\begin{center}\n\\sodocot{\n\t§60 & 2 \\\\\n\t30 & 2 \\\\\n\t15 & 3 \\\\\n\t5 & 5 \\\\\n\t1 &\n}\n\\end{center}",
      },
      {
        block: true,
        hint: "Tự điền: [số [nhánh] [nhánh]] — nút không có nhánh (số nguyên tố) được khoanh tròn",
        label: "Sơ đồ cây (tự điền)",
        source: "\\begin{center}\n\\sodocay{[§60 [6 [2] [3]] [10 [2] [5]]]}\n\\end{center}",
      },
      { block: true, hint: "Chỉ gõ số, máy tự chia dần cho số nguyên tố nhỏ nhất", label: "Sơ đồ cột (tự động)", source: "\\begin{center}\n\\phantichcot{§}\n\\end{center}" },
      { block: true, hint: "Chỉ gõ số, máy tự tách", label: "Sơ đồ cây (tự động)", source: "\\begin{center}\n\\phantichcay{§}\n\\end{center}" },
    ],
  },
];
