/**
 * Reads questions written with the ex_test package, as Vietnamese teachers do:
 *
 *   \begin{ex} Đề bài…
 *     \choice {\True $3$} {$4$} {$5$} {$6$}      (trắc nghiệm 4 lựa chọn)
 *     \choiceTF {\True a)} {b)} {c)} {\True d)}  (đúng / sai)
 *     \shortans{2,5}                             (trả lời ngắn)
 *     \loigiai{ Lời giải… }
 *   \end{ex}
 */

export type QuestionKind = "choice" | "true-false" | "short" | "essay";

export type ParsedOption = { readonly text: string; readonly correct: boolean };

export type ParsedQuestion = {
  readonly kind: QuestionKind;
  readonly body: string;
  readonly options: readonly ParsedOption[];
  /** ex_test's optional layout argument: \choice[2] → 2 columns. */
  readonly columns: number | null;
  readonly shortAnswer: string | null;
  readonly solution: string | null;
  /** ex_test's \immini{đề + phương án}{hình}: the figure shown beside the whole question. */
  readonly sideFigure: string | null;
};

/** Removes % comments (not \%), keeping line breaks. */
/** Only text inside \begin{ex}…\end{ex} is a question; anything else is plain text (no "Câu k."). */
export function isExSource(source: string): boolean {
  return /\\begin\{ex\}/.test(stripComments(source));
}

/** "Câu k" numbers for a list of blocks: questions are counted, plain-text blocks get null. */
export function questionNumbers(sources: readonly string[]): (number | null)[] {
  let n = 0;
  return sources.map((source) => (isExSource(source) ? (n += 1) : null));
}

export function stripComments(source: string): string {
  return source.replace(/(^|[^\\])%.*$/gm, "$1");
}

/** Reads a balanced {…} group starting at `index` (skipping whitespace). */
export function readGroup(source: string, index: number): { readonly content: string; readonly end: number } | null {
  let i = index;
  while (i < source.length && /\s/.test(source[i]!)) i += 1;
  if (source[i] !== "{") return null;

  let depth = 0;
  for (let j = i; j < source.length; j += 1) {
    const char = source[j]!;
    if (char === "\\") {
      j += 1;
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) return { content: source.slice(i + 1, j), end: j + 1 };
    }
  }
  return null;
}

/** Reads an optional […] argument. */
function readOptional(source: string, index: number): { readonly content: string; readonly end: number } | null {
  let i = index;
  while (i < source.length && /[ \t]/.test(source[i]!)) i += 1;
  if (source[i] !== "[") return null;
  const close = source.indexOf("]", i);
  return close < 0 ? null : { content: source.slice(i + 1, close), end: close + 1 };
}

/** Finds `\name` as a whole command (not a prefix of a longer one). */
function findCommand(source: string, name: string, from = 0): number {
  const pattern = new RegExp(`\\\\${name}(?![A-Za-z])`, "g");
  pattern.lastIndex = from;
  return pattern.exec(source)?.index ?? -1;
}

const TRUE = /\\True(?![A-Za-z])\s*/;

function readOptions(source: string, start: number, nameLength: number): { options: ParsedOption[]; columns: number | null; end: number } {
  let i = start + nameLength + 1;
  const optional = readOptional(source, i);
  const columns = optional && /^\d+$/.test(optional.content.trim()) ? Number(optional.content.trim()) : null;
  if (optional) i = optional.end;

  const options: ParsedOption[] = [];
  for (;;) {
    const group = readGroup(source, i);
    if (!group) break;
    options.push({ correct: TRUE.test(group.content), text: group.content.replace(TRUE, "").trim() });
    i = group.end;
  }
  return { columns, end: i, options };
}

/** The content of one ex block (with or without \begin{ex}…\end{ex}). */
export function parseQuestion(source: string): ParsedQuestion {
  const clean = stripComments(source);
  const rawInner = /\\begin\{ex\}([\s\S]*?)(?:\\end\{ex\}|$)/.exec(clean)?.[1] ?? clean;
  const rows = exRows(source);
  const inner = rows === null ? rawInner : rawInner.replace(/^\s*\[\s*\d\s*\]/, "");
  const parsed = parseInner(inner);
  // \begin{ex}[2] → 2 rows of options (2 per row); [4] → one option per row. \choice[k] wins.
  if (parsed.kind === "choice" && parsed.columns === null && rows !== null) return { ...parsed, columns: 4 / rows };
  return parsed;
}

/** Rows asked for with \begin{ex}[n] (n = 1, 2 or 4), or null. */
export function exRows(source: string): number | null {
  const match = /\\begin\{ex\}\s*\[\s*(\d)\s*\]/.exec(stripComments(source));
  const n = match ? Number(match[1]) : NaN;
  return n === 1 || n === 2 || n === 4 ? n : null;
}

/** For ex_test (whose \begin{ex}[…] is a heading): \begin{ex}[n] → \begin{ex} plus \choice[4/n]. */
export function exLayoutForTex(source: string): string {
  const rows = exRows(source);
  if (rows === null) return source;
  let out = source.replace(/\\begin\{ex\}\s*\[\s*\d\s*\]/, "\\begin{ex}");
  const at = findCommand(out, "choice");
  if (at >= 0 && !readOptional(out, at + "\\choice".length)) {
    const end = at + "\\choice".length;
    out = `${out.slice(0, end)}[${4 / rows}]${out.slice(end)}`;
  }
  return out;
}

function parseInner(inner: string): ParsedQuestion {

  const solutionAt = findCommand(inner, "loigiai");
  const solutionGroup = solutionAt >= 0 ? readGroup(inner, solutionAt + "\\loigiai".length) : null;
  const solution = solutionGroup ? solutionGroup.content.trim() : null;
  const main = solutionAt >= 0 ? inner.slice(0, solutionAt) + (solutionGroup ? inner.slice(solutionGroup.end) : "") : inner;

  // \immini{đề … \choice{…}…}{hình}: the options live inside the left column.
  const immini = findCommand(main, "immini");
  if (immini >= 0) {
    const left = readGroup(main, immini + "\\immini".length);
    const right = left ? readGroup(main, left.end) : null;
    if (left && right && /\\(choiceTF|choice|shortans)(?![A-Za-z])/.test(left.content)) {
      const inside = parseParts(left.content, solution);
      const before = main.slice(0, immini).trim();
      const after = main.slice(right.end).trim();
      return { ...inside, body: [before, inside.body, after].filter(Boolean).join("\n"), sideFigure: right.content.trim() };
    }
  }

  return parseParts(main, solution);
}

function parseParts(main: string, solution: string | null): ParsedQuestion {
  const sideFigure = null;
  const tf = findCommand(main, "choiceTF");
  const choice = findCommand(main, "choice");
  const short = findCommand(main, "shortans");

  if (tf >= 0) {
    const read = readOptions(main, tf, "choiceTF".length);
    return { body: main.slice(0, tf).trim(), columns: read.columns, kind: "true-false", options: read.options, shortAnswer: null, sideFigure, solution };
  }
  if (choice >= 0) {
    const read = readOptions(main, choice, "choice".length);
    return { body: main.slice(0, choice).trim(), columns: read.columns, kind: "choice", options: read.options, shortAnswer: null, sideFigure, solution };
  }
  if (short >= 0) {
    let i = short + "\\shortans".length;
    const optional = readOptional(main, i);
    if (optional) i = optional.end;
    const group = readGroup(main, i);
    return { body: main.slice(0, short).trim(), columns: null, kind: "short", options: [], shortAnswer: group?.content.trim() ?? "", sideFigure, solution };
  }
  return { body: main.trim(), columns: null, kind: "essay", options: [], shortAnswer: null, sideFigure, solution };
}

/** Splits a pasted exam into its \begin{ex}…\end{ex} blocks (the whole text if there are none). */
export function splitExBlocks(text: string): string[] {
  const blocks = text.match(/\\begin\{ex\}[\s\S]*?\\end\{ex\}/g);
  return blocks && blocks.length > 0 ? blocks.map((block) => block.trim()) : text.trim() ? [text.trim()] : [];
}

/** Letters used for options: A B C D… and a) b) c) d) for true/false statements. */
export function optionLabel(kind: QuestionKind, index: number): string {
  return kind === "true-false" ? `${String.fromCharCode(97 + index)})` : `${String.fromCharCode(65 + index)}.`;
}

/** Rebuilds an ex block with the options in a new order (for "trộn đề"). */
export function reorderOptions(source: string, order: readonly number[]): string {
  const clean = source;
  const command = findCommand(clean, "choiceTF") >= 0 ? "choiceTF" : findCommand(clean, "choice") >= 0 ? "choice" : null;
  if (!command) return source;

  const start = findCommand(clean, command);
  let i = start + command.length + 1;
  const optional = readOptional(clean, i);
  if (optional) i = optional.end;
  const groups: string[] = [];
  let end = i;
  for (;;) {
    const group = readGroup(clean, end);
    if (!group) break;
    groups.push(group.content);
    end = group.end;
  }
  if (groups.length !== order.length) return source;
  const head = clean.slice(0, i);
  const rebuilt = order.map((index) => `\n    {${groups[index]}}`).join("");
  return `${head}${rebuilt}${clean.slice(end)}`;
}

export type FigurePlacement = "side" | "center" | "cursor";

/**
 * Puts \hinhve{id} into a question where ex_test expects it:
 *  - side: \immini{đề + phương án}{\hinhve{id}} (replaces the figure of an existing \immini);
 *  - center: a centred figure under the statement, before the options;
 *  - cursor: at `cursor` when it lies inside the ex block, otherwise like center.
 */
export function placeFigure(source: string, id: string, placement: FigurePlacement, cursor?: number): string {
  const figure = `\\hinhve{${id}}`;
  const begin = source.indexOf("\\begin{ex}");
  const contentStart = begin >= 0 ? begin + "\\begin{ex}".length : 0;
  const endAt = source.lastIndexOf("\\end{ex}");
  const contentEnd = endAt >= 0 ? endAt : source.length;

  if (placement === "cursor" && cursor !== undefined && cursor >= contentStart && cursor <= contentEnd) {
    return source.slice(0, cursor) + figure + source.slice(cursor);
  }

  if (placement === "side") {
    const immini = findCommand(source, "immini");
    if (immini >= 0) {
      const left = readGroup(source, immini + "\\immini".length);
      const right = left ? readGroup(source, left.end) : null;
      if (left && right) {
        const rightStart = source.indexOf("{", left.end);
        return `${source.slice(0, rightStart)}{${figure}}${source.slice(right.end)}`;
      }
    }
    // Wrap the statement and its options (everything before \loigiai) in \immini.
    const solution = findCommand(source, "loigiai", contentStart);
    const wrapEnd = solution >= 0 && solution < contentEnd ? solution : contentEnd;
    const inner = source.slice(contentStart, wrapEnd).replace(/^\s*\n/, "").replace(/\s+$/, "");
    const indent = /^[ \t]*/.exec(inner)?.[0] ?? "\t";
    return `${source.slice(0, contentStart)}\n${indent}\\immini{${inner.trim()}\n${indent}}{\n${indent}\t${figure}\n${indent}}\n${indent}${source.slice(wrapEnd).replace(/^\s+/, "")}`;
  }

  // center: just before the options / answer / solution / \end{ex}.
  const anchors = ["choiceTF", "choice", "shortans", "loigiai"].map((name) => findCommand(source, name, contentStart)).filter((index) => index >= 0 && index < contentEnd);
  const at = anchors.length > 0 ? Math.min(...anchors) : contentEnd;
  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  const insertAt = /^\s*$/.test(source.slice(lineStart, at)) ? lineStart : at;
  const indent = /^[ \t]*/.exec(source.slice(lineStart))?.[0] ?? "\t";
  return `${source.slice(0, insertAt)}${indent}\\begin{center}${figure}\\end{center}\n${source.slice(insertAt)}`;
}

/** Whether the question already shows figure `id`. */
export function usesFigure(source: string, id: string): boolean {
  return source.includes(`\\hinhve{${id}}`);
}
