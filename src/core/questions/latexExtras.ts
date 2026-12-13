/**
 * Shared helpers for the ready-made commands of the question editor ("Mẫu lệnh"):
 *  - \heva{…} / \hoac{…} (systems and alternatives, as Vietnamese teachers write them);
 *  - enumerate labels a), (a), 1), i)… (enumitem short labels);
 *  - tabular → rows of cells;
 *  - \phantichcot{n} / \phantichcay{n}: prime factorisation as a column or a tree.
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

/** The "staircase" tree of the textbook: n splits into its smallest prime (circled) and the rest. */
export function factorTreeSvg(n: number): string | null {
  const factors = primeFactors(n);
  if (!factors) return null;
  const dx = 46;
  const dy = 52;
  const steps = factors.length - 1;
  const pad = 18; // room for the circles (r = 15) at the edges
  const height = steps * dy + 44;
  const font = 'font-family="Times New Roman, serif" font-size="19" text-anchor="middle" dominant-baseline="central"';
  let value = n;
  let lines = "";
  let labels = "";
  // The first prime sits one step left of the number, so the drawing starts at dx + pad.
  const ox = steps === 0 ? pad : dx + pad;
  const oy = 20;
  const width = ox + steps * dx + pad;
  factors.forEach((p, k) => {
    const x = ox + k * dx;
    const y = oy + k * dy;
    if (k === steps) {
      // The last factor is prime itself: circled.
      labels += `<circle cx="${x}" cy="${y}" r="15" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="${x}" y="${y}" ${font}>${p}</text>`;
      return;
    }
    labels += `<text x="${x}" y="${y}" ${font}>${value}</text>`;
    const px = x - dx;
    const py = y + dy;
    lines += `<line x1="${x - 6}" y1="${y + 11}" x2="${px + 7}" y2="${py - 15}"/><line x1="${x + 6}" y1="${y + 11}" x2="${x + dx - 7}" y2="${py - 13}"/>`;
    labels += `<circle cx="${px}" cy="${py}" r="15" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="${px}" y="${py}" ${font}>${p}</text>`;
    value /= p;
  });
  if (steps === 0) labels = `<circle cx="${ox}" cy="${oy}" r="15" fill="none" stroke="currentColor" stroke-width="1.3"/><text x="${ox}" y="${oy}" ${font}>${n}</text>`;
  return `<svg class="ndv-factor-tree" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="currentColor"><g stroke="currentColor" stroke-width="1.3">${lines}</g>${labels}</svg>`;
}

/** .tex for \phantichcot{n}: a tabular with the vertical bar of the textbook. */
export function factorColumnTex(n: number): string | null {
  const rows = factorColumnRows(n);
  if (!rows) return null;
  return `\\begin{tabular}{r|l}\n${rows.map(([value, p]) => `$${value}$ & ${p === null ? "" : `$${p}$`}`).join(" \\\\\n")}\n\\end{tabular}`;
}

/** .tex for \phantichcay{n}: the same staircase tree in TikZ (only base TikZ). */
export function factorTreeTikz(n: number): string | null {
  const factors = primeFactors(n);
  if (!factors) return null;
  const steps = factors.length - 1;
  if (steps === 0) return `\\begin{tikzpicture}\n  \\node[draw,circle,inner sep=2pt] at (0,0) {$${n}$};\n\\end{tikzpicture}`;
  const nodes: string[] = [];
  const edges: string[] = [];
  let value = n;
  factors.forEach((p, k) => {
    if (k === steps) {
      nodes.push(`  \\node[draw,circle] (n${k}) at (${k},${k}) {$${p}$};`);
      return;
    }
    nodes.push(`  \\node (n${k}) at (${k},${k}) {$${value}$};`);
    nodes.push(`  \\node[draw,circle] (p${k}) at (${k - 1},${k + 1}) {$${p}$};`);
    edges.push(`  \\draw (n${k}) -- (p${k});`, `  \\draw (n${k}) -- (n${k + 1});`);
    value /= p;
  });
  // Every node first, then the lines (a line can only reach a node that exists).
  return ["\\begin{tikzpicture}[x=0.9cm,y=-1cm,every node/.style={inner sep=2pt}]", ...nodes, ...edges, "\\end{tikzpicture}"].join("\n");
}

/** Replaces \phantichcot{n} / \phantichcay{n} with plain LaTeX for the .tex export. */
export function expandFactorCommands(source: string): string {
  return source.replace(/\\phantich(cot|cay)\{([^}]*)\}/g, (match, kind: string, arg: string) => {
    const n = parseFactorArg(arg);
    const tex = kind === "cot" ? factorColumnTex(n) : factorTreeTikz(n);
    return tex ?? `% ${match}: số không hợp lệ (cần số nguyên từ 2 đến 1 000 000 000)`;
  });
}
