import katex from "katex";

import { readGroup, stripComments } from "./exParser";
import { columnRows, factorColumnRows, factorTreeSvg, KATEX_MACROS, leadingOption, listLabeler, parseFactorArg, parseTabular, parseTree, treeSvg } from "./latexExtras";

/**
 * LaTeX as teachers type it in a question (Vietnamese text, $…$ math, \textbf,
 * itemize, \immini, figures) → HTML. Math goes through KaTeX; the rest is a
 * small, forgiving reader that never throws.
 */
export type FigureResolver = (id: string) => string | null;

const MATH_ENVS = new Set(["align", "align*", "gather", "gather*", "equation", "equation*", "eqnarray", "eqnarray*", "cases", "array", "matrix", "pmatrix", "bmatrix", "vmatrix", "aligned", "multline", "multline*"]);

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function math(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, { displayMode: display, macros: { ...KATEX_MACROS }, output: "html", strict: "ignore", throwOnError: false, trust: false });
  } catch {
    return `<code class="ndv-tex-error">${escapeHtml(tex)}</code>`;
  }
}

/** Index just after the \end{name} matching a \begin{name} that starts at `from`. */
function findEnd(source: string, name: string, from: number): { readonly inner: string; readonly end: number } | null {
  const begin = `\\begin{${name}}`;
  const end = `\\end{${name}}`;
  let depth = 0;
  let i = from;
  while (i < source.length) {
    if (source.startsWith(begin, i)) {
      depth += 1;
      i += begin.length;
      continue;
    }
    if (source.startsWith(end, i)) {
      depth -= 1;
      if (depth === 0) return { end: i + end.length, inner: source.slice(from + begin.length, i) };
      i += end.length;
      continue;
    }
    i += 1;
  }
  return null;
}

const SIMPLE_TEXT: Readonly<Record<string, string>> = {
  quad: "&emsp;", qquad: "&emsp;&emsp;", ",": "&thinsp;", ";": "&ensp;", " ": " ", "%": "%", "&": "&amp;", "_": "_", "#": "#", "{": "{", "}": "}", "$": "$",
  dots: "…", ldots: "…", hfill: '<span class="ndv-hfill"></span>', newline: "<br>", par: "<br>", LaTeX: "LaTeX", TeX: "TeX",
};
const WRAP: Readonly<Record<string, [string, string]>> = {
  textbf: ["<b>", "</b>"], textit: ["<i>", "</i>"], emph: ["<i>", "</i>"], underline: ["<u>", "</u>"], text: ["", ""], textrm: ["", ""], mbox: ["", ""],
  textsc: ['<span style="font-variant:small-caps">', "</span>"], texttt: ["<code>", "</code>"], textcolor: ["", ""],
};
const DROP_WITH_ARG = new Set(["vspace", "hspace", "vspace*", "hspace*", "label", "setlength"]);
const DROP = new Set(["columnbreak", "noindent", "centering", "medskip", "smallskip", "bigskip", "indent", "item", "small", "large", "Large", "normalsize", "footnotesize"]);

export function latexToHtml(source: string, figures: FigureResolver = () => null): string {
  return render(stripComments(source), figures)
    .replace(/(?:\s*\n\s*){2,}/g, '<span class="ndv-par"></span>')
    .replace(/\n/g, " ");
}

function render(src: string, figures: FigureResolver): string {
  let out = "";
  let i = 0;

  while (i < src.length) {
    const char = src[i]!;

    // Display math: $$…$$, \[…\]
    if (src.startsWith("$$", i)) {
      const close = src.indexOf("$$", i + 2);
      if (close > 0) {
        out += `<div class="ndv-display">${math(src.slice(i + 2, close), true)}</div>`;
        i = close + 2;
        continue;
      }
    }
    if (src.startsWith("\\[", i)) {
      const close = src.indexOf("\\]", i + 2);
      if (close > 0) {
        out += `<div class="ndv-display">${math(src.slice(i + 2, close), true)}</div>`;
        i = close + 2;
        continue;
      }
    }
    // Inline math: $…$, \(…\)
    if (char === "$") {
      let close = i + 1;
      while (close < src.length && !(src[close] === "$" && src[close - 1] !== "\\")) close += 1;
      if (close < src.length) {
        out += math(src.slice(i + 1, close), false);
        i = close + 1;
        continue;
      }
    }
    if (src.startsWith("\\(", i)) {
      const close = src.indexOf("\\)", i + 2);
      if (close > 0) {
        out += math(src.slice(i + 2, close), false);
        i = close + 2;
        continue;
      }
    }

    if (char === "\\") {
      // Environments
      const env = /^\\begin\{([^}]+)\}/.exec(src.slice(i));
      if (env) {
        const name = env[1]!;
        const found = findEnd(src, name, i);
        if (found) {
          out += environment(name, found.inner, figures);
          i = found.end;
          continue;
        }
      }

      const command = /^\\([A-Za-z]+\*?|.)/.exec(src.slice(i));
      if (command) {
        const name = command[1]!;
        let j = i + command[0].length;

        if (name === "\\") {
          // \\ (optionally \\[2mm])
          const skip = /^\[[^\]]*\]/.exec(src.slice(j));
          out += "<br>";
          i = j + (skip ? skip[0].length : 0);
          continue;
        }
        if (name in SIMPLE_TEXT) {
          out += SIMPLE_TEXT[name];
          i = j;
          if (/^[A-Za-z]/.test(name) && src[i] === " ") i += 1;
          continue;
        }
        if (name === "textcolor" || name === "color") {
          const color = readGroup(src, j);
          if (color) j = color.end;
          if (name === "color") {
            i = j;
            continue;
          }
          const body = readGroup(src, j);
          if (body) {
            out += `<span style="color:${escapeHtml(color?.content ?? "inherit").replace(/[^#\w]/g, "")}">${render(body.content, figures)}</span>`;
            i = body.end;
            continue;
          }
        }
        if (name in WRAP) {
          const body = readGroup(src, j);
          if (body) {
            const [open, close] = WRAP[name]!;
            out += open + render(body.content, figures) + close;
            i = body.end;
            continue;
          }
        }
        if (name === "immini" || name === "impicinpar") {
          const left = readGroup(src, j);
          const right = left ? readGroup(src, left.end) : null;
          if (left && right) {
            out += `<div class="ndv-immini"><div class="ndv-immini-text">${render(left.content, figures)}</div><div class="ndv-immini-fig">${render(right.content, figures)}</div></div>`;
            i = right.end;
            continue;
          }
        }
        if (name === "sodocot" || name === "sodocay") {
          const arg = readGroup(src, j);
          if (arg) {
            out += name === "sodocot" ? columnHtml(columnRows(arg.content), figures) : treeHtml(arg.content);
            i = arg.end;
            continue;
          }
        }
        if (name === "phantichcot" || name === "phantichcay") {
          const arg = readGroup(src, j);
          if (arg) {
            out += factorDiagram(name, arg.content);
            i = arg.end;
            continue;
          }
        }
        if ((name === "heva" || name === "hoac") && src[j] === "{") {
          // Typed outside $…$: still show the system / alternatives.
          const arg = readGroup(src, j);
          if (arg) {
            out += math(`\\${name}{${arg.content}}`, false);
            i = arg.end;
            continue;
          }
        }
        if (name === "hinhve") {
          const id = readGroup(src, j);
          if (id) {
            const svg = figures(id.content.trim());
            out += svg ? `<span class="ndv-figure" data-figure="${escapeHtml(id.content.trim())}">${svg}</span>` : `<span class="ndv-figure-missing">[Chưa có hình ${escapeHtml(id.content)}]</span>`;
            i = id.end;
            continue;
          }
        }
        if (DROP_WITH_ARG.has(name)) {
          const arg = readGroup(src, j);
          i = arg ? arg.end : j;
          continue;
        }
        if (DROP.has(name)) {
          i = j;
          continue;
        }
        // Lone math commands typed outside $…$ (\alpha, \Delta…): show them as math.
        out += math(`\\${name}`, false);
        i = j;
        continue;
      }
    }

    if (char === "~") {
      out += "&nbsp;";
      i += 1;
      continue;
    }
    if (char === "{" || char === "}") {
      i += 1;
      continue;
    }

    out += escapeHtml(char);
    i += 1;
  }

  return out;
}

function environment(name: string, inner: string, figures: FigureResolver): string {
  if (MATH_ENVS.has(name)) {
    return `<div class="ndv-display">${math(`\\begin{${name}}${inner}\\end{${name}}`, true)}</div>`;
  }
  if (name === "itemize" || name === "enumerate") {
    const { option, rest } = leadingOption(inner);
    const items = rest.split(/\\item(?![A-Za-z])/).slice(1);
    const label = name === "enumerate" ? listLabeler(option) : null;
    const tag = name === "itemize" ? "ul" : "ol";
    if (label) {
      // a), (a), 1)… : labels written out, so they show the same everywhere.
      return `<ol class="ndv-list ndv-list-labeled">${items.map((item, index) => `<li><span class="ndv-li-label">${escapeHtml(label(index))}</span> ${render(item.replace(/^\s*\[[^\]]*\]/, ""), figures)}</li>`).join("")}</ol>`;
    }
    return `<${tag} class="ndv-list">${items.map((item) => `<li>${render(item.replace(/^\s*\[[^\]]*\]/, ""), figures)}</li>`).join("")}</${tag}>`;
  }
  if (name === "multicols" || name === "multicols*") {
    const count = /^\s*\{(\d)\}/.exec(inner);
    const body = count ? inner.slice(count[0].length) : inner;
    return `<div class="ndv-multicols" style="--mcols:${count ? count[1] : 2}">${render(body, figures)}</div>`;
  }
  if (name === "tabular" || name === "tabular*" || name === "tabularx") {
    const table = parseTabular(name === "tabular" ? inner : inner.replace(/^\s*\{[^}]*\}/, ""));
    if (table) return tabularHtml(table, figures);
  }
  if (name === "center") return `<div class="ndv-center">${render(inner, figures)}</div>`;
  if (name === "tikzpicture") {
    return '<span class="ndv-figure-missing">[Hình TikZ — dùng nút “Chèn hình đang vẽ” để hiện hình ở đây]</span>';
  }
  if (name === "ex") return render(inner, figures);
  return render(inner, figures);
}

function tabularHtml(table: NonNullable<ReturnType<typeof parseTabular>>, figures: FigureResolver): string {
  const columns = table.align.length;
  const rows = table.rows
    .map((cells, r) => {
      const tds = Array.from({ length: columns }, (_, c) => {
        const style = [
          `text-align:${table.align[c]}`,
          table.vlines[c] && c === 0 ? "border-left:1px solid currentColor" : "",
          table.vlines[c + 1] ? "border-right:1px solid currentColor" : "",
          table.hlines[r] ? "border-top:1px solid currentColor" : "",
          table.hlines[r + 1] && r === table.rows.length - 1 ? "border-bottom:1px solid currentColor" : "",
        ]
          .filter(Boolean)
          .join(";");
        return `<td style="${style}">${render(cells[c] ?? "", figures)}</td>`;
      }).join("");
      return `<tr>${tds}</tr>`;
    })
    .join("");
  return `<table class="ndv-tabular"><tbody>${rows}</tbody></table>`;
}

/** \sodocot{60 & 2 \\ …}: the column diagram as the teacher wrote it (cells may be left empty). */
function columnHtml(rows: readonly (readonly string[])[], figures: FigureResolver): string {
  // A cell that is only a number is set like math, the same as the automatic diagram.
  const cell = (text: string) => (/^\s*\d[\d\s.]*$/.test(text) ? math(text.trim(), false) : render(text, figures));
  const body = rows.map(([left = "", right = ""]) => `<tr><td class="ndv-fc-n">${cell(left) || "&nbsp;"}</td><td class="ndv-fc-p">${cell(right)}</td></tr>`).join("");
  return `<table class="ndv-factor-column"><tbody>${body}</tbody></table>`;
}

/** \sodocay{[60 [6 [2] [3]] [10 [2] [5]]]}: the tree as the teacher wrote it. */
function treeHtml(text: string): string {
  const tree = parseTree(text);
  if (!tree) return '<span class="ndv-figure-missing">[Sơ đồ cây: viết dạng [60 [2] [30 [2] [15 [3] [5]]]]]</span>';
  return sizedTree(treeSvg(tree));
}

/** Sized in em (19px text in the drawing) so it grows with the preview / presenter font. */
function sizedTree(svg: string): string {
  const height = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 0);
  return `<span class="ndv-factor">${svg.replace("<svg ", `<svg style="height:${(height / 19).toFixed(2)}em;width:auto" `)}</span>`;
}

/** \phantichcot{60}: the textbook column (number | smallest prime); \phantichcay{60}: the tree. */
function factorDiagram(name: string, arg: string): string {
  const n = parseFactorArg(arg);
  if (name === "phantichcay") {
    const svg = factorTreeSvg(n);
    if (svg) return sizedTree(svg);
  } else {
    const rows = factorColumnRows(n);
    if (rows) {
      const body = rows.map(([value, p]) => `<tr><td class="ndv-fc-n">${math(String(value), false)}</td><td class="ndv-fc-p">${p === null ? "" : math(String(p), false)}</td></tr>`).join("");
      return `<table class="ndv-factor-column"><tbody>${body}</tbody></table>`;
    }
  }
  if (!arg.trim()) return `<span class="ndv-figure-missing">[Gõ số cần phân tích vào \\${name}{…}]</span>`;
  return `<span class="ndv-figure-missing">[Cần số nguyên từ 2 đến 1 000 000 000: ${escapeHtml(arg)}]</span>`;
}
