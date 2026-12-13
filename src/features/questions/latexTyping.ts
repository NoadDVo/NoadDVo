/**
 * Typing helpers for the LaTeX editor (pure functions, so they can be tested):
 *  - ( [ { $ insert their closing pair, or wrap the selection;
 *  - typing the closing character just before the same one steps over it;
 *  - Backspace inside an empty pair removes both;
 *  - Enter keeps the indentation, and after \begin{…} adds the matching \end{…};
 *  - command completion after a backslash.
 */
export type EditState = { readonly value: string; readonly start: number; readonly end: number };

const PAIRS: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}", $: "$" };
const CLOSERS = new Set([")", "]", "}", "$"]);

const escaped = (value: string, at: number) => {
  let count = 0;
  for (let i = at - 1; i >= 0 && value[i] === "\\"; i -= 1) count += 1;
  return count % 2 === 1;
};

/** The edit a key makes, or null to let the textarea handle it. */
export function applyTypingKey(state: EditState, key: string): EditState | null {
  const { end, start, value } = state;
  const selected = value.slice(start, end);
  const next = value[end] ?? "";

  if (key in PAIRS) {
    const close = PAIRS[key]!;
    // "\{" pairs with "\}" (braces typed as text in math).
    if (key === "{" && escaped(value, start)) {
      return { end: start + 1 + selected.length, start: start + 1, value: `${value.slice(0, start)}{${selected}\\}${value.slice(end)}` };
    }
    if (selected) return { end: start + 1 + selected.length, start: start + 1, value: `${value.slice(0, start)}${key}${selected}${close}${value.slice(end)}` };
    // Step over a closing $ that is already there.
    if (key === "$" && next === "$" && start === end) return { end: start + 1, start: start + 1, value };
    // Don't pair right before a letter or digit (e.g. typing "(" in front of a word).
    if (/[A-Za-z0-9À-ỹ]/.test(next)) return null;
    return { end: start + 1, start: start + 1, value: `${value.slice(0, start)}${key}${close}${value.slice(end)}` };
  }

  if (CLOSERS.has(key) && start === end && next === key) return { end: start + 1, start: start + 1, value };

  if (key === "Backspace" && start === end && start > 0) {
    const previous = value[start - 1]!;
    if (PAIRS[previous] === next && !escaped(value, start - 1)) return { end: start - 1, start: start - 1, value: value.slice(0, start - 1) + value.slice(start + 1) };
    return null;
  }

  if (key === "Enter") {
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const line = value.slice(lineStart, start);
    const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
    const env = /\\begin\{([^}]+)\}\s*$/.exec(line);
    if (env) {
      const name = env[1]!;
      const rest = value.slice(end);
      const hasEnd = new RegExp(`^\\s*\\\\end\\{${name.replace(/[*]/g, "\\*")}\\}`).test(rest);
      const inner = `\n${indent}\t`;
      const closing = hasEnd ? "" : `\n${indent}\\end{${name}}`;
      const at = start + inner.length;
      return { end: at, start: at, value: value.slice(0, start) + inner + closing + rest };
    }
    // Between "{" and "}": open the braces on their own lines.
    if (value[start - 1] === "{" && next === "}") {
      const inner = `\n${indent}\t`;
      return { end: start + inner.length, start: start + inner.length, value: `${value.slice(0, start)}${inner}\n${indent}${value.slice(end)}` };
    }
    if (!indent) return null;
    return { end: start + 1 + indent.length, start: start + 1 + indent.length, value: `${value.slice(0, start)}\n${indent}${value.slice(end)}` };
  }

  return null;
}

/** Wraps the selection (or the cursor) with `before` / `after`. */
export function wrapSelection(state: EditState, before: string, after: string): EditState {
  const selected = state.value.slice(state.start, state.end);
  const value = state.value.slice(0, state.start) + before + selected + after + state.value.slice(state.end);
  return { end: state.start + before.length + selected.length, start: state.start + before.length, value };
}

/* Command completion ------------------------------------------------------------- */

export type Completion = { readonly name: string; readonly insert: string; readonly hint: string; readonly preview?: string };

const c = (name: string, insert: string, hint: string, preview?: string): Completion => ({ hint, insert, name, ...(preview ? { preview } : {}) });

export const COMPLETIONS: readonly Completion[] = [
  c("dfrac", "\\dfrac{§}{}", "phân số", "\\dfrac{a}{b}"),
  c("frac", "\\frac{§}{}", "phân số nhỏ", "\\frac{a}{b}"),
  c("sqrt", "\\sqrt{§}", "căn bậc hai", "\\sqrt{x}"),
  c("sqrt[n]", "\\sqrt[§]{}", "căn bậc n", "\\sqrt[n]{x}"),
  c("overrightarrow", "\\overrightarrow{§}", "vectơ", "\\overrightarrow{AB}"),
  c("vec", "\\vec{§}", "vectơ một chữ", "\\vec{a}"),
  c("widehat", "\\widehat{§}", "góc", "\\widehat{ABC}"),
  c("overline", "\\overline{§}", "gạch trên", "\\overline{AB}"),
  c("left(", "\\left(§\\right)", "ngoặc tròn co giãn", "\\left(\\dfrac12\\right)"),
  c("left[", "\\left[§\\right]", "ngoặc vuông co giãn", "\\left[\\dfrac12\\right]"),
  c("left|", "\\left|§\\right|", "trị tuyệt đối", "\\left|x\\right|"),
  c("begin{cases}", "\\begin{cases}\n\t§ \\\\\n\t\n\\end{cases}", "hệ phương trình", "\\begin{cases}x\\\\y\\end{cases}"),
  c("begin{array}", "\\begin{array}{§}\n\t\n\\end{array}", "bảng / mảng"),
  c("begin{center}", "\\begin{center}\n\t§\n\\end{center}", "căn giữa"),
  c("begin{itemize}", "\\begin{itemize}\n\t\\item §\n\\end{itemize}", "danh sách gạch đầu dòng"),
  c("begin{enumerate}", "\\begin{enumerate}\n\t\\item §\n\\end{enumerate}", "danh sách đánh số"),
  c("begin{ex}", "\\begin{ex}\n\t§\n\\end{ex}", "khung câu hỏi"),
  c("begin{enumerate}[a)]", "\\begin{enumerate}[a)]\n\t\\item §\n\t\\item \n\\end{enumerate}", "các ý a), b)"),
  c("begin{align*}", "\\begin{align*}\n\t§ &= \\\\\n\t&= \n\\end{align*}", "biến đổi thẳng dấu ="),
  c("begin{tabular}", "\\begin{tabular}{|c|c|}\n\t\\hline\n\t§ & \\\\\n\t\\hline\n\\end{tabular}", "bảng kẻ ô"),
  c("begin{multicols}", "\\begin{multicols}{2}\n\t§\n\\end{multicols}", "chia 2 cột"),
  c("heva", "\\heva{§ \\\\ }", "hệ (ngoặc nhọn)", "\\heva{x+y=1\\\\x-y=3}"),
  c("hoac", "\\hoac{§ \\\\ }", "hoặc (ngoặc vuông)", "\\hoac{x=1\\\\x=2}"),
  c("sodocot", "\\sodocot{\n\t§ & \\\\\n\t & \n}", "sơ đồ cột tự điền (số & ước)"),
  c("sodocay", "\\sodocay{[§ [] []]}", "sơ đồ cây tự điền [số [nhánh] [nhánh]]"),
  c("phantichcot", "\\phantichcot{§}", "sơ đồ cột phân tích ra thừa số nguyên tố"),
  c("phantichcay", "\\phantichcay{§}", "sơ đồ cây phân tích ra thừa số nguyên tố"),
  c("choice", "\\choice\n\t{\\True §}\n\t{}\n\t{}\n\t{}", "4 phương án A, B, C, D"),
  c("choiceTF", "\\choiceTF\n\t{\\True §}\n\t{}\n\t{}\n\t{}", "đúng / sai a), b), c), d)"),
  c("shortans", "\\shortans{§}", "đáp số trả lời ngắn"),
  c("loigiai", "\\loigiai{\n\t§\n}", "lời giải"),
  c("True", "\\True ", "phương án đúng"),
  c("immini", "\\immini{§}{\n\t\n}", "đề trái, hình phải"),
  c("hinhve", "\\hinhve{§}", "chèn hình đã có (H1, H2…)"),
  c("textbf", "\\textbf{§}", "chữ đậm"),
  c("textit", "\\textit{§}", "chữ nghiêng"),
  c("underline", "\\underline{§}", "gạch chân"),
  c("text", "\\text{§}", "chữ trong công thức"),
  c("lim", "\\lim\\limits_{x\\to §}", "giới hạn", "\\lim\\limits_{x\\to a}"),
  c("int", "\\displaystyle\\int_{§}^{}", "tích phân", "\\int_a^b"),
  c("sum", "\\displaystyle\\sum_{§}^{}", "tổng", "\\sum"),
  c("log", "\\log_{§}", "lôgarit", "\\log_a"),
  c("ln", "\\ln ", "lôgarit tự nhiên", "\\ln"),
  c("sin", "\\sin ", "sin", "\\sin"),
  c("cos", "\\cos ", "cos", "\\cos"),
  c("tan", "\\tan ", "tan", "\\tan"),
  c("cot", "\\cot ", "cot", "\\cot"),
  c("infty", "\\infty", "vô cực", "\\infty"),
  c("le", "\\le ", "≤", "\\le"),
  c("ge", "\\ge ", "≥", "\\ge"),
  c("ne", "\\ne ", "≠", "\\ne"),
  c("pm", "\\pm ", "±", "\\pm"),
  c("cdot", "\\cdot ", "nhân chấm", "\\cdot"),
  c("times", "\\times ", "nhân", "\\times"),
  c("Rightarrow", "\\Rightarrow ", "suy ra", "\\Rightarrow"),
  c("Leftrightarrow", "\\Leftrightarrow ", "tương đương", "\\Leftrightarrow"),
  c("in", "\\in ", "thuộc", "\\in"),
  c("notin", "\\notin ", "không thuộc", "\\notin"),
  c("subset", "\\subset ", "tập con", "\\subset"),
  c("cap", "\\cap ", "giao", "\\cap"),
  c("cup", "\\cup ", "hợp", "\\cup"),
  c("varnothing", "\\varnothing", "tập rỗng", "\\varnothing"),
  c("mathbb{R}", "\\mathbb{R}", "tập số thực", "\\mathbb{R}"),
  c("perp", "\\perp ", "vuông góc", "\\perp"),
  c("parallel", "\\parallel ", "song song", "\\parallel"),
  c("triangle", "\\triangle ", "tam giác", "\\triangle"),
  c("circ", "^\\circ", "độ", "60^\\circ"),
  c("alpha", "\\alpha", "α", "\\alpha"),
  c("beta", "\\beta", "β", "\\beta"),
  c("gamma", "\\gamma", "γ", "\\gamma"),
  c("Delta", "\\Delta", "Δ", "\\Delta"),
  c("pi", "\\pi", "π", "\\pi"),
  c("varphi", "\\varphi", "φ", "\\varphi"),
  c("quad", "\\quad ", "khoảng trắng"),
  c("displaystyle", "\\displaystyle ", "công thức cỡ lớn"),
];

/** The command being typed just before the cursor (\dfr → "dfr"), or null. */
export function completionPrefix(value: string, cursor: number): string | null {
  const match = /\\([A-Za-z{[(|]*)$/.exec(value.slice(Math.max(0, cursor - 30), cursor));
  return match && !escaped(value, cursor - match[0].length) ? match[1]! : null;
}

/** Commands for the question text (not used inside $…$). */
const TEXT_ONLY = new Set(["begin{enumerate}[a)]", "begin{tabular}", "begin{multicols}", "begin{align*}", "phantichcot", "phantichcay", "sodocot", "sodocay", "begin{ex}", "begin{center}", "begin{itemize}", "begin{enumerate}", "choice", "choiceTF", "shortans", "loigiai", "True", "immini", "hinhve", "textbf", "textit", "underline"]);

export function matchCompletions(prefix: string, inMath = false): Completion[] {
  const lower = prefix.toLowerCase();
  // Inside $…$ the question commands go last; outside, they come first.
  const rank = (item: Completion) => (TEXT_ONLY.has(item.name) === inMath ? 1 : 0);
  const starts = COMPLETIONS.filter((item) => item.name.toLowerCase().startsWith(lower));
  const contains = lower.length >= 2 ? COMPLETIONS.filter((item) => !starts.includes(item) && item.name.toLowerCase().includes(lower)) : [];
  // Exact-case match first (e.g. \Delta before \delta).
  return [...starts.sort((a, b) => rank(a) - rank(b) || Number(!a.name.startsWith(prefix)) - Number(!b.name.startsWith(prefix)) || a.name.length - b.name.length), ...contains].slice(0, 8);
}

/** Replaces the typed "\pre" with the completion; the cursor goes to §. */
export function applyCompletion(state: EditState, prefix: string, item: Completion): EditState {
  const from = state.start - prefix.length - 1;
  const [before, after = ""] = item.insert.split("§");
  // Keep the indentation of the line for multi-line snippets.
  const lineStart = state.value.lastIndexOf("\n", from - 1) + 1;
  const indent = /^[ \t]*/.exec(state.value.slice(lineStart))?.[0] ?? "";
  const indentText = (text: string) => text.replace(/\n/g, `\n${indent}`);
  const head = indentText(before!);
  const value = state.value.slice(0, from) + head + indentText(after) + state.value.slice(state.end);
  return { end: from + head.length, start: from + head.length, value };
}
