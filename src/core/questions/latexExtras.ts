import { readGroup } from "./exParser";

/**
 * Shared helpers for the ready-made commands of the question editor ("Mẫu lệnh"):
 *  - \heva{…} / \hoac{…} (systems and alternatives, as Vietnamese teachers write them);
 *  - enumerate labels a), (a), 1), i)… (enumitem short labels);
 *  - tabular → rows of cells;
 *  - \phantichcot{n} / \phantichcay{n}: prime factorisation as a column or a tree (automatic);
 *  - \sodocot{…} / \sodocay{[…]}: the same diagrams written by the teacher.
 * Used by the HTML preview, the Word export and the .tex export so all three agree.
 */

/** KaTeX macros: what ex_test's \heva and \hoac print. */
export const KATEX_MACROS: Readonly<Record<string, string>> = {
  "\\heva": "\\left\\{\\begin{aligned}#1\\end{aligned}\\right.",
  "\\hoac": "\\left[\\begin{aligned}#1\\end{aligned}\\right.",
};

/** Preamble lines that make the commands compile with any class (ex_test may already define \heva / \hoac). */
export const TEX_PREAMBLE_EXTRAS = [
  "\\usepackage[shortlabels]{enumitem}",
  "\\usepackage{multicol}",
  "\\providecommand{\\heva}[1]{\\left\\{\\begin{aligned}#1\\end{aligned}\\right.}",
  "\\providecommand{\\hoac}[1]{\\left[\\begin{aligned}#1\\end{aligned}\\right.}",
];

// ---------------------------------------------------------------- list labels

const roman = (n: number) => {
  const table: [number, string][] = [[10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [value, digits] of table) while (n >= value) (out += digits), (n -= value);
  return out;
};

/**
 * Label maker for \begin{enumerate}[a)] style options: the first a / A / 1 / i / I in the
 * option is the counter, the rest is kept ("(a)", "a.", "Câu 1:"). Also reads label=\alph*).
 */
export function listLabeler(option: string | null): ((index: number) => string) | null {
  if (!option) return null;
  let text = option.trim();
  const labelKey = /label\s*=\s*([^,]+)/.exec(text);
  if (labelKey) {
    text = labelKey[1]!.trim().replace(/^\{|\}$/g, "");
    const map: Record<string, string> = { "\\alph*": "a", "\\Alph*": "A", "\\arabic*": "1", "\\roman*": "i", "\\Roman*": "I" };
    for (const [command, short] of Object.entries(map)) text = text.replace(command, short);
  } else if (/=/.test(text)) return null;
  const match = /[aA1iI]/.exec(text);
  if (!match) return null;
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + 1);
  const counter = match[0];
  return (index: number) => {
    const n = index + 1;
    const value =
      counter === "a" ? String.fromCharCode(96 + ((index % 26) + 1)) : counter === "A" ? String.fromCharCode(64 + ((index % 26) + 1)) : counter === "i" ? roman(n) : counter === "I" ? roman(n).toUpperCase() : String(n);
    return `${before}${value}${after}`;
  };
}

/** Reads a leading [option] (after \begin{enumerate}); returns it and the rest. */
export function leadingOption(inner: string): { readonly option: string | null; readonly rest: string } {
  const match = /^\s*\[([^\]]*)\]/.exec(inner);
  return match ? { option: match[1]!, rest: inner.slice(match[0].length) } : { option: null, rest: inner };
}

// ---------------------------------------------------------------- tabular

export type TabularData = {
  readonly align: readonly ("left" | "center" | "right")[];
  /** Vertical rule after column k (index k+1); index 0 = before the first column. */
  readonly vlines: readonly boolean[];
  /** Horizontal rule above row k (index k); index rows.length = under the last row. */
  readonly hlines: readonly boolean[];
  readonly rows: readonly (readonly string[])[];
};

/** Splits on `sep` at brace depth 0 and outside $…$. */
function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inMath = false;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (char === "\\" && text.startsWith(sep, i) && sep.startsWith("\\") && depth === 0 && !inMath) {
      parts.push(text.slice(start, i));
      i += sep.length - 1;
      start = i + 1;
      continue;
    }
    if (char === "\\") {
      i += 1;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") depth = Math.max(0, depth - 1);
    else if (char === "$") inMath = !inMath;
    else if (char === sep && depth === 0 && !inMath) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** `inner` is what follows \begin{tabular}: "{|c|cc|} a & b \\ \hline …". */
export function parseTabular(inner: string): TabularData | null {
  const spec = /^\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(inner);
  if (!spec) return null;
  const align: ("left" | "center" | "right")[] = [];
  const vlines: boolean[] = [false];
  const letters = spec[1]!.replace(/[pmb]\{[^}]*\}/g, "l").replace(/@\{[^}]*\}/g, "");
  for (const char of letters) {
    if (char === "|") vlines[align.length] = true;
    else if (char === "l" || char === "c" || char === "r") {
      align.push(char === "l" ? "left" : char === "r" ? "right" : "center");
      vlines[align.length] = false;
    }
  }
  if (align.length === 0) return null;

  const body = inner.slice(spec[0].length);
  const rawRows = splitTop(body, "\\\\");
  const rows: string[][] = [];
  const hlines: boolean[] = [false];
  for (const raw of rawRows) {
    let text = raw.replace(/^\s*\[[^\]]*\]/, "");
    // \hline / \cline before the row's cells belong above this row.
    while (/^\s*\\(hline|cline\{[^}]*\})/.test(text)) {
      hlines[rows.length] = true;
      text = text.replace(/^\s*\\(hline|cline\{[^}]*\})/, "");
    }
    if (!text.trim()) continue;
    const cells = splitTop(text, "&").map((cell) => cell.trim());
    rows.push(cells);
    hlines[rows.length] = false;
  }
  return { align, hlines, rows, vlines };
}

// ---------------------------------------------------------------- prime factorisation

export const FACTOR_MAX = 1_000_000_000;

/** Prime factors in increasing order (60 → [2, 2, 3, 5]); null when n is not an integer in 2…10⁹. */
export function primeFactors(n: number): number[] | null {
  if (!Number.isInteger(n) || n < 2 || n > FACTOR_MAX) return null;
  const factors: number[] = [];
  let rest = n;
  for (let p = 2; p * p <= rest; p += p === 2 ? 1 : 2) {
    while (rest % p === 0) {
      factors.push(p);
      rest /= p;
    }
  }
  if (rest > 1) factors.push(rest);
  return factors;
}

/** Rows of the column diagram: [60, 2], [30, 2], [15, 3], [5, 5], [1, null]. */
export function factorColumnRows(n: number): [number, number | null][] | null {
  const factors = primeFactors(n);
  if (!factors) return null;
  const rows: [number, number | null][] = [];
  let value = n;
  for (const p of factors) {
    rows.push([value, p]);
    value /= p;
  }
  rows.push([1, null]);
  return rows;
}

export const parseFactorArg = (text: string) => Number(text.replace(/[\s.,]/g, ""));

// ---------------------------------------------------------------- trees (sơ đồ cây)

export type TreeNode = { readonly label: string; readonly children: readonly TreeNode[] };

/**
 * Bracket notation of the forest package: "[60 [6 [2] [3]] [10 [2] [5]]]".
 * A node is [label child child …]; labels are plain text ($…$ is dropped). Never throws.
 */
export function parseTree(text: string): TreeNode | null {
  const source = text.trim().startsWith("[") ? text.trim() : `[${text.trim()}]`;
  let i = 0;
  const node = (): TreeNode | null => {
    while (i < source.length && /\s/.test(source[i]!)) i += 1;
    if (source[i] !== "[") return null;
    i += 1;
    let label = "";
    while (i < source.length && source[i] !== "[" && source[i] !== "]") label += source[i++];
    const children: TreeNode[] = [];
    for (;;) {
      while (i < source.length && /\s/.test(source[i]!)) i += 1;
      if (source[i] === "[") {
        const child = node();
        if (!child) break;
        children.push(child);
        continue;
      }
      if (source[i] === "]") i += 1;
      break;
    }
    return { children, label: label.replace(/\$/g, "").replace(/\\(cdot|times)/g, (_m, op: string) => (op === "cdot" ? "·" : "×")).replace(/[{}\\]/g, "").trim() };
  };
  const root = node();
  return root && (root.label || root.children.length > 0) ? root : null;
}

type Placed = { readonly node: TreeNode; readonly x: number; readonly y: number; readonly r: number; readonly leaf: boolean; readonly parent: number };

const charWidth = 10.5;
const leafRadius = (label: string) => Math.max(15, label.length * 5.6 + 7);

/** Leaves side by side, each parent centred over its children (the usual textbook drawing). */
function layoutTree(root: TreeNode): { readonly nodes: Placed[]; readonly width: number; readonly height: number } {
  const labels: string[] = [];
  const collect = (node: TreeNode) => (labels.push(node.label), node.children.forEach(collect));
  collect(root);
  const slot = Math.max(46, Math.max(...labels.map((label) => label.length)) * charWidth + 16);
  const dy = 52;
  const nodes: Placed[] = [];
  let nextLeaf = 0;
  const place = (node: TreeNode, depth: number, parent: number): number => {
    const index = nodes.length;
    const leaf = node.children.length === 0;
    nodes.push({ leaf, node, parent, r: leaf ? leafRadius(node.label) : 0, x: 0, y: depth * dy });
    let x: number;
    if (leaf) x = nextLeaf++ * slot;
    else {
      const xs = node.children.map((child) => place(child, depth + 1, index));
      x = (Math.min(...xs) + Math.max(...xs)) / 2;
    }
    nodes[index] = { ...nodes[index]!, x };
    return x;
  };
  place(root, 0, -1);
  const pad = Math.max(18, ...nodes.map((item) => (item.leaf ? item.r : (item.node.label.length * charWidth) / 2) + 4));
  const maxX = Math.max(...nodes.map((item) => item.x));
  const maxY = Math.max(...nodes.map((item) => item.y));
  return { height: maxY + 44, nodes: nodes.map((item) => ({ ...item, x: item.x + pad, y: item.y + 20 })), width: maxX + 2 * pad };
}

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** SVG of a tree: leaves (the primes) circled. */
export function treeSvg(root: TreeNode): string {
  const { height, nodes, width } = layoutTree(root);
  const font = 'font-family="Times New Roman, serif" font-size="19" text-anchor="middle" dominant-baseline="central"';
  let lines = "";
  let labels = "";
  for (const item of nodes) {
    if (item.parent >= 0) {
      const parent = nodes[item.parent]!;
      const angle = Math.atan2(item.y - parent.y, item.x - parent.x);
      const startY = parent.y + 11;
      const startX = parent.x + (Math.cos(angle) * 11) / Math.max(0.3, Math.sin(angle));
      const end = item.leaf ? item.r + 1 : 13;
      lines += `<line x1="${startX.toFixed(1)}" y1="${startY}" x2="${(item.x - Math.cos(angle) * end).toFixed(1)}" y2="${(item.y - Math.sin(angle) * end).toFixed(1)}"/>`;
    }
    if (item.leaf) labels += `<circle cx="${item.x}" cy="${item.y}" r="${item.r.toFixed(1)}" fill="none" stroke="currentColor" stroke-width="1.3"/>`;
    labels += `<text x="${item.x}" y="${item.y}" ${font}>${escapeXml(item.node.label)}</text>`;
  }
  const w = Math.ceil(width);
  return `<svg class="ndv-factor-tree" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" fill="currentColor"><g stroke="currentColor" stroke-width="1.3">${lines}</g>${labels}</svg>`;
}

/** The same tree in TikZ (base TikZ only): every node, then the lines. */
export function treeTikz(root: TreeNode): string {
  const { nodes } = layoutTree(root);
  const cm = (px: number) => (px / 52).toFixed(2);
  const body = nodes.map((item, k) => `  \\node${item.leaf ? "[draw,circle]" : ""} (t${k}) at (${cm(item.x)},${cm(-item.y)}) {${item.node.label ? `$${item.node.label.replace(/·/g, "\\cdot ").replace(/×/g, "\\times ")}$` : "\\phantom{0}"}};`);
  const edges = nodes.flatMap((item, k) => (item.parent >= 0 ? [`  \\draw (t${item.parent}) -- (t${k});`] : []));
  return ["\\begin{tikzpicture}[every node/.style={inner sep=2pt}]", ...body, ...edges, "\\end{tikzpicture}"].join("\n");
}

/** Id of the Word picture of a \sodocay tree (same text → same picture). */
export function treeId(text: string): string {
  let hash = 0;
  for (const char of text.replace(/\s+/g, " ").trim()) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return `__sodocay_${(hash >>> 0).toString(36)}`;
}

// ---------------------------------------------------------------- automatic diagrams (\phantichcot, \phantichcay)

/** The textbook tree of n: n splits into its smallest prime (a leaf) and the rest. */
export function factorTree(n: number): TreeNode | null {
  const factors = primeFactors(n);
  if (!factors) return null;
  const build = (value: number, k: number): TreeNode =>
    k === factors.length - 1 ? { children: [], label: String(value) } : { children: [{ children: [], label: String(factors[k]) }, build(value / factors[k]!, k + 1)], label: String(value) };
  return build(n, 0);
}

export function factorTreeSvg(n: number): string | null {
  const tree = factorTree(n);
  return tree ? treeSvg(tree) : null;
}

export function factorTreeTikz(n: number): string | null {
  const tree = factorTree(n);
  return tree ? treeTikz(tree) : null;
}

/** .tex for \phantichcot{n}: a tabular with the vertical bar of the textbook. */
export function factorColumnTex(n: number): string | null {
  const rows = factorColumnRows(n);
  if (!rows) return null;
  return `\\begin{tabular}{r|l}\n${rows.map(([value, p]) => `$${value}$ & ${p === null ? "" : `$${p}$`}`).join(" \\\\\n")}\n\\end{tabular}`;
}

// ---------------------------------------------------------------- hand-made column (\sodocot)

/** "60 & 2 \\ 30 & 2 \\ 1 &" → [["60","2"],["30","2"],["1",""]]: what the teacher wrote, cell by cell. */
export function columnRows(text: string): string[][] {
  return splitTop(text, "\\\\")
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const [left = "", right = ""] = splitTop(row, "&").map((cell) => cell.trim());
      return [left, right];
    });
}

export function columnTex(text: string): string {
  return `\\begin{tabular}{r|l}\n${columnRows(text).map(([left, right]) => `${left} & ${right}`).join(" \\\\\n")}\n\\end{tabular}`;
}

// ---------------------------------------------------------------- .tex export

/** Each \name{…} in source (nested braces allowed): start, end and content. */
export function commandArgs(source: string, name: string): { readonly start: number; readonly end: number; readonly content: string }[] {
  const found: { start: number; end: number; content: string }[] = [];
  const pattern = new RegExp(`\\\\${name}(?![A-Za-z])`, "g");
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const group = readGroup(source, match.index + match[0].length);
    if (!group) continue;
    found.push({ content: group.content, end: group.end, start: match.index });
    pattern.lastIndex = group.end;
  }
  return found;
}

function replaceCommand(source: string, name: string, make: (content: string) => string): string {
  let out = "";
  let last = 0;
  for (const found of commandArgs(source, name)) {
    out += source.slice(last, found.start) + make(found.content);
    last = found.end;
  }
  return out + source.slice(last);
}

/** Replaces the diagram commands with plain LaTeX (tabular / TikZ) for the .tex export. */
export function expandFactorCommands(source: string): string {
  let out = source.replace(/\\phantich(cot|cay)\{([^}]*)\}/g, (match, kind: string, arg: string) => {
    const n = parseFactorArg(arg);
    const tex = kind === "cot" ? factorColumnTex(n) : factorTreeTikz(n);
    return tex ?? `% ${match}: số không hợp lệ (cần số nguyên từ 2 đến 1 000 000 000)`;
  });
  out = replaceCommand(out, "sodocot", columnTex);
  out = replaceCommand(out, "sodocay", (content) => {
    const tree = parseTree(content);
    return tree ? treeTikz(tree) : `% \\sodocay: chưa đọc được cây (viết dạng [60 [2] [30 [2] [15 [3] [5]]]])`;
  });
  return out;
}
