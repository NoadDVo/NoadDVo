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
};

/** Removes % comments (not \%), keeping line breaks. */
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
  const inner = /\\begin\{ex\}([\s\S]*?)(?:\\end\{ex\}|$)/.exec(clean)?.[1] ?? clean;

  const solutionAt = findCommand(inner, "loigiai");
  const solutionGroup = solutionAt >= 0 ? readGroup(inner, solutionAt + "\\loigiai".length) : null;
  const solution = solutionGroup ? solutionGroup.content.trim() : null;
  const main = solutionAt >= 0 ? inner.slice(0, solutionAt) + (solutionGroup ? inner.slice(solutionGroup.end) : "") : inner;

  const tf = findCommand(main, "choiceTF");
  const choice = findCommand(main, "choice");
  const short = findCommand(main, "shortans");

  if (tf >= 0) {
    const read = readOptions(main, tf, "choiceTF".length);
    return { body: main.slice(0, tf).trim(), columns: read.columns, kind: "true-false", options: read.options, shortAnswer: null, solution };
  }
  if (choice >= 0) {
    const read = readOptions(main, choice, "choice".length);
    return { body: main.slice(0, choice).trim(), columns: read.columns, kind: "choice", options: read.options, shortAnswer: null, solution };
  }
  if (short >= 0) {
    let i = short + "\\shortans".length;
    const optional = readOptional(main, i);
    if (optional) i = optional.end;
    const group = readGroup(main, i);
    return { body: main.slice(0, short).trim(), columns: null, kind: "short", options: [], shortAnswer: group?.content.trim() ?? "", solution };
  }
  return { body: main.trim(), columns: null, kind: "essay", options: [], shortAnswer: null, solution };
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
